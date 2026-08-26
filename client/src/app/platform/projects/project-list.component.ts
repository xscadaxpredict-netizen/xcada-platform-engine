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
                // Preserve existing statuses to prevent UI flickering on refresh
                const existingData = this.dataSource.data;
                const newIds = new Set(projects.map(p => p.id));
                
                // Remove deleted projects
                for (let i = existingData.length - 1; i >= 0; i--) {
                    if (!newIds.has(existingData[i].id)) {
                        existingData.splice(i, 1);
                    }
                }

                // Add or update projects
                projects.forEach(newP => {
                    const existingP = existingData.find(p => p.id === newP.id);
                    if (existingP) {
                        // Update properties, preserve runningStatus
                        Object.assign(existingP, newP);
                    } else {
                        newP.runningStatus = 'loading';
                        newP.isOutdated = false;
                        existingData.push(newP);
                    }
                });

                // Trigger change detection for table if needed, though ngFor on array mutates work fine
                // this.dataSource.data = [...existingData]; // Unnecessary if we rely on mutate, but mat-table might need it if we used it. Since we use *ngFor of dataSource.data, mutation is fine.
                // Wait, to be safe with MatTableDataSource, we should reassign the array reference:
                this.dataSource.data = [...existingData];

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
                    <head>
                        <title>Opening ${project.name} | XCADA Platform Engine</title>
                        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap" rel="stylesheet">
                        <style>
                            body {
                                margin: 0; padding: 0; display: flex; justify-content: center; align-items: center;
                                height: 100vh; background: radial-gradient(circle at 50% 50%, #232f3e 0%, #0f172a 100%);
                                color: #ffffff; font-family: 'Inter', sans-serif; overflow: hidden;
                            }
                            .loading-container {
                                text-align: center; position: relative; z-index: 10;
                                background: rgba(35, 47, 62, 0.6); padding: 4rem 5rem;
                                border-radius: 16px; border: 1px solid rgba(255,255,255,0.05);
                                box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);
                                backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
                                animation: slideUp 0.8s cubic-bezier(0.16, 1, 0.3, 1);
                            }
                            @keyframes slideUp {
                                from { opacity: 0; transform: translateY(40px); }
                                to { opacity: 1; transform: translateY(0); }
                            }
                            .scada-spinner {
                                position: relative; width: 120px; height: 120px; margin: 0 auto 2rem auto;
                            }
                            .scada-spinner .circle-1 {
                                position: absolute; top: 0; left: 0; right: 0; bottom: 0;
                                border: 3px solid rgba(236, 114, 17, 0.2); border-top-color: #ec7211;
                                border-radius: 50%; animation: spin 1.5s cubic-bezier(0.68, -0.55, 0.265, 1.55) infinite;
                            }
                            .scada-spinner .circle-2 {
                                position: absolute; top: 15px; left: 15px; right: 15px; bottom: 15px;
                                border: 3px solid rgba(0, 115, 187, 0.2); border-bottom-color: #0073bb;
                                border-radius: 50%; animation: spin-reverse 2s cubic-bezier(0.68, -0.55, 0.265, 1.55) infinite;
                            }
                            .scada-spinner .core {
                                position: absolute; top: 35px; left: 35px; right: 35px; bottom: 35px;
                                background: #ec7211; border-radius: 50%; box-shadow: 0 0 20px #ec7211;
                                animation: pulse 1s ease-in-out infinite alternate;
                            }
                            @keyframes spin { to { transform: rotate(360deg); } }
                            @keyframes spin-reverse { to { transform: rotate(-360deg); } }
                            @keyframes pulse { 
                                0% { transform: scale(0.8); opacity: 0.8; }
                                100% { transform: scale(1); opacity: 1; box-shadow: 0 0 40px #ec7211; }
                            }
                            h2 { font-size: 2.2rem; font-weight: 800; margin: 0 0 10px 0; letter-spacing: -0.5px; }
                            .accent { color: #ec7211; }
                            p { font-size: 1.1rem; color: #94a3b8; margin: 0; font-weight: 400; }
                            .progress-bar {
                                width: 100%; height: 4px; background: rgba(255,255,255,0.1);
                                border-radius: 2px; margin-top: 30px; overflow: hidden; position: relative;
                            }
                            .progress-bar-fill {
                                position: absolute; top: 0; left: 0; bottom: 0; width: 50%;
                                background: linear-gradient(90deg, #ec7211, #0073bb);
                                animation: progress 2s ease-in-out infinite;
                            }
                            @keyframes progress { 0% { left: -50%; } 100% { left: 100%; } }
                            
                            .grid-bg {
                                position: absolute; top: 0; left: 0; right: 0; bottom: 0;
                                background-size: 40px 40px;
                                background-image: 
                                    linear-gradient(to right, rgba(255, 255, 255, 0.03) 1px, transparent 1px),
                                    linear-gradient(to bottom, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
                                z-index: 1;
                            }
                        </style>
                    </head>
                    <body>
                        <div class="grid-bg"></div>
                        <div class="loading-container">
                            <div class="scada-spinner">
                                <div class="circle-1"></div>
                                <div class="circle-2"></div>
                                <div class="core"></div>
                            </div>
                            <h2>Initializing <span class="accent">${project.name}</span></h2>
                            <p>Establishing secure telemetry connection...</p>
                            <div class="progress-bar">
                                <div class="progress-bar-fill"></div>
                            </div>
                        </div>
                    </body>
                </html>
            `);
        }

        this.projectService.launch(project.id).subscribe({
            next: (res: any) => {
                let url = res.url || `${window.location.protocol}//${window.location.hostname}:${res.port}`;
                let userJson = localStorage.getItem('currentUser');
                
                // If backend provided a project-specific token, use it instead of the global token
                if (res.projectUserJson) {
                    userJson = JSON.stringify(res.projectUserJson);
                }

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

    trackProject(index: number, project: any): string {
        return project.id;
    }
}
