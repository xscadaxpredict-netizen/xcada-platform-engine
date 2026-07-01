import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { MatSort } from '@angular/material/sort';
import { MatDialog } from '@angular/material/dialog';
import { ProjectService } from '../../_services/project.service';
import { TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { ConfirmDialogComponent } from '../../gui-helpers/confirm-dialog/confirm-dialog.component';
import { ProjectDialogComponent } from './project-dialog.component'; // Force IDE refresh
import { ProjectDetailComponent } from './project-detail/project-detail.component';
import { AuthService } from '../../_services/auth.service';
import { PlatformService } from '../../_services/platform.service';

@Component({
    selector: 'app-project-list',
    templateUrl: './project-list.component.html',
    styleUrls: ['./project-list.component.css']
})
export class ProjectListComponent implements OnInit, OnDestroy {
    displayedColumns = ['name', 'status', 'tagsUsage', 'devicesUsage', 'viewsUsage', 'actions'];
    dataSource = new MatTableDataSource<any>([]);
    isLoading = false;
    currentOrgId: string;
    isProjectUser = false;
    private refreshTimer: any;

    orgTagsUsed = 0;
    orgTagsTotal = 0;
    orgDevicesUsed = 0;
    orgDevicesTotal = 0;
    orgProjectsUsed = 0;
    orgProjectsTotal = 0;
    orgViewsUsed = 0;
    orgViewsTotal = 0;

    @ViewChild(MatSort) sort: MatSort;

    constructor(
        private projectService: ProjectService,
        private platformService: PlatformService,
        private translateService: TranslateService,
        private toastr: ToastrService,
        private dialog: MatDialog,
        private authService: AuthService
    ) { }

    ngOnInit(): void {
        const user = this.authService.getUserProfile();
        this.currentOrgId = user?.orgId;
        this.isProjectUser = user?.userType === 'project';
        this.loadData();
        this.refreshTimer = setInterval(() => this.loadData(true), 5000);
    }

    ngOnDestroy(): void {
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
            this.refreshTimer = null;
        }
    }

    ngAfterViewInit() {
        this.dataSource.sort = this.sort;
    }

    loadData(silent = false) {
        if (!silent) {
            this.isLoading = true;
        }

        // Load org subscription info for the progress bar at the top
        if (this.currentOrgId) {
            this.platformService.getOrganizations().subscribe(orgs => {
                const myOrg = orgs.find(o => o.id === this.currentOrgId);
                if (myOrg && myOrg.subscriptions && myOrg.subscriptions.length > 0) {
                    const sub = myOrg.subscriptions.find(s => s.status === 'active') || myOrg.subscriptions[0];
                    this.orgProjectsUsed = sub.usedProjects || 0;
                    this.orgProjectsTotal = sub.assignedMaxProjects !== null ? sub.assignedMaxProjects : (sub.plan?.maxProjects || 0);

                    // We will compute allocated tags/devices from projects list below instead of trusting usedTags, 
                    // or we can just use the sub limits for total
                    this.orgTagsTotal = sub.assignedMaxTags !== null ? sub.assignedMaxTags : (sub.plan?.maxTags || 0);
                    this.orgDevicesTotal = sub.assignedMaxDevices !== null ? sub.assignedMaxDevices : (sub.plan?.maxDevices || 0);
                    this.orgViewsTotal = sub.assignedMaxViews !== null ? sub.assignedMaxViews : (sub.plan?.maxViews || 0);
                }
            });
        }

        this.projectService.getAll().subscribe({
            next: (projects: any[]) => {
                this.dataSource.data = projects.map((p) => ({
                    ...p,
                    runningStatus: 'loading'
                }));

                // Fetch real status for each project
                this.dataSource.data.forEach(p => {
                    this.projectService.getStatus(p.id).subscribe({
                        next: (res: any) => {
                            p.runningStatus = res.running ? 'running' : 'stopped';
                            p.isOutdated = res.isOutdated || false;
                        },
                        error: () => {
                            p.runningStatus = 'stopped';
                            p.isOutdated = false;
                        }
                    });
                });

                // Calculate allocated tags/devices/views from projects
                this.orgTagsUsed = projects.reduce((sum, p) => sum + (p.maxTags || 0), 0);
                this.orgDevicesUsed = projects.reduce((sum, p) => sum + (p.maxDevices || 0), 0);
                this.orgViewsUsed = projects.reduce((sum, p) => sum + (p.maxViews || 0), 0);

                if (!silent) {
                    this.isLoading = false;
                }
            },
            error: (err) => {
                if (!silent) {
                    this.toastr.error('Failed to load projects');
                    this.isLoading = false;
                }
            }
        });
    }

    getTagsPercent(): number {
        if (!this.orgTagsTotal) return 0;
        return (this.orgTagsUsed / this.orgTagsTotal) * 100;
    }

    getDevicesPercent(): number {
        if (!this.orgDevicesTotal) return 0;
        return (this.orgDevicesUsed / this.orgDevicesTotal) * 100;
    }

    getProjectsPercent(): number {
        if (!this.orgProjectsTotal) return 0;
        return (this.orgProjectsUsed / this.orgProjectsTotal) * 100;
    }

    getViewsPercent(): number {
        if (!this.orgViewsTotal) return 0;
        return (this.orgViewsUsed / this.orgViewsTotal) * 100;
    }

    onCreateProject() {
        const dialogRef = this.dialog.open(ProjectDialogComponent, {
            width: '500px',
            data: { isEdit: false, orgId: this.currentOrgId }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.toastr.success('Project created successfully');
                this.loadData();
            }
        });
    }

    onEditProject(project: any) {
        const dialogRef = this.dialog.open(ProjectDialogComponent, {
            width: '500px',
            data: { isEdit: true, project: project, orgId: this.currentOrgId }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.toastr.success('Project updated successfully');
                this.loadData();
            }
        });
    }

    onViewProject(project: any) {
        const dialogRef = this.dialog.open(ProjectDetailComponent, {
            width: '700px',
            data: { project: project }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.loadData();
            }
        });
    }

    onDeleteProject(project: any) {
        const msg = `Are you sure you want to delete ${project.name}? This cannot be undone.`;
        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: { msg: msg },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.projectService.delete(project.id).subscribe({
                    next: () => {
                        this.toastr.success('Project deleted successfully');
                        this.platformService.capacityReload$.next();
                        this.loadData();
                    },
                    error: (err) => this.toastr.error('Delete failed: ' + (err.error?.message || err.message))
                });
            }
        });
    }

    onStartProject(project: any) {
        this.toastr.info(`Starting project ${project.name}...`);
        this.projectService.launch(project.id).subscribe({
            next: () => {
                this.toastr.success(`Project started successfully`);
                this.loadData();
            },
            error: (err) => this.toastr.error('Failed to start project: ' + (err.error?.message || err.message))
        });
    }

    onStopProject(project: any) {
        this.toastr.info(`Stopping project ${project.name}...`);
        this.projectService.stop(project.id).subscribe({
            next: () => {
                this.toastr.success(`Project stopped successfully`);
                this.loadData();
            },
            error: (err) => this.toastr.error('Failed to stop project: ' + (err.error?.message || err.message))
        });
    }

    onOpenProject(project: any) {
        this.toastr.info(`Preparing and Launching project ${project.name}...`);
        
        // Open the tab immediately to avoid browser popup blockers
        const loadingTab = window.open('about:blank', '_blank');
        if (loadingTab) {
            loadingTab.document.write(`
                <html>
                    <head><title>Opening ${project.name}...</title></head>
                    <body style="display:flex; justify-content:center; align-items:center; height:100vh; background-color:#1e1e1e; color:white; font-family:sans-serif; margin:0;">
                        <div style="text-align:center;">
                            <h2 style="margin-bottom: 20px;">Starting ${project.name}...</h2>
                            <div style="width: 40px; height: 40px; border: 4px solid rgba(255,255,255,0.3); border-radius: 50%; border-top-color: #fff; animation: spin 1s ease-in-out infinite; margin: 0 auto;"></div>
                            <style>@keyframes spin { to { transform: rotate(360deg); } }</style>
                            <p style="margin-top: 20px; color: #aaa;">Please wait while the environment is being prepared...</p>
                        </div>
                    </body>
                </html>
            `);
        }

        this.projectService.launch(project.id).subscribe({
            next: (res: any) => {
                let url = res.url || `${window.location.protocol}//${window.location.hostname}:${res.port}`;
                const userJson = localStorage.getItem('currentUser');
                if (userJson) {
                    try {
                        const ssoParam = encodeURIComponent(btoa(unescape(encodeURIComponent(userJson))));
                        url += `${url.includes('?') ? '&' : '?'}sso=${ssoParam}`;
                    } catch (e) {
                        console.error('Failed to encode SSO token:', e);
                    }
                }
                
                // Add artificial 3 second delay to simulate building
                setTimeout(() => {
                    if (loadingTab) {
                        loadingTab.location.href = url;
                    } else {
                        // Fallback if popup was somehow blocked or lost
                        window.open(url, '_blank');
                    }
                }, 3000);
            },
            error: (err) => {
                this.toastr.error('Failed to open project: ' + (err.error?.message || err.message));
                if (loadingTab) {
                    loadingTab.close();
                }
            }
        });
    }

    onUpdateProject(project: any) {
        this.toastr.info(`Updating project ${project.name} to latest image...`);
        this.projectService.updateContainer(project.id).subscribe({
            next: () => {
                this.toastr.success(`Project updated successfully`);
                this.loadData();
            },
            error: (err) => this.toastr.error('Failed to update project: ' + (err.error?.message || err.message))
        });
    }
}
