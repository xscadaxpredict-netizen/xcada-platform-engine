import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { PlatformService } from '../../_services/platform.service';
import { Observable, forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { Organization, SubscriptionPlan, OrgSubscription } from '../../_models/platform';
import { MatTableDataSource } from '@angular/material/table';
import { AuthService } from '../../_services/auth.service';

@Component({
    selector: 'app-platform-dashboard',
    templateUrl: './platform-dashboard.component.html',
    styleUrls: ['./platform-dashboard.component.css']
})
export class PlatformDashboardComponent implements OnInit {
    organizations: Organization[] = [];
    orgsCount = 0;
    plansCount = 0;
    activeSubsCount = 0;

    orgsDataSource = new MatTableDataSource<Organization>([]);
    displayedOrgColumns: string[] = ['name', 'type', 'status'];

    subscription: OrgSubscription; // For current summary
    isLoading = false;
    isAdmin = false;
    isBroker = false;
    isClient = false;
    currentOrgId: string;

    projectsCount = 0;
    parentOrgName = '';
    currentOrgName = '';

    constructor(
        private platformService: PlatformService,
        private authService: AuthService,
        private router: Router
    ) {
        const user = this.authService.getUserProfile();
        this.isAdmin = user?.orgType === 'provider';
        this.isBroker = user?.orgType === 'broker';
        this.isClient = user?.orgType === 'client';
        this.currentOrgId = user?.orgId;
    }

    ngOnInit(): void {
        const user = this.authService.getUserProfile();
        if (user?.orgType === 'client') {
            this.router.navigate(['/platform/orgs']);
            return;
        }
        this.loadData();
    }

    loadData() {
        this.isLoading = true;
        forkJoin({
            orgs: this.platformService.getOrganizations(),
            plans: this.platformService.getPlans(),
            subs: this.platformService.getSubscriptions(),
            projects: this.platformService.getProjects()
        }).pipe(
            finalize(() => this.isLoading = false)
        ).subscribe({
            next: (data) => {
                const currentUser = this.authService.getUserProfile();
                console.log('Dashboard Data Loaded:', data);
                console.log('Current User Profile:', currentUser);

                this.organizations = data.orgs;
                this.orgsCount = data.orgs.length;
                this.orgsDataSource.data = data.orgs.slice(0, 6);

                this.plansCount = data.plans.length;

                this.activeSubsCount = data.subs.filter(s => s.status === 'active').length;

                // Client Specifics
                this.projectsCount = data.projects ? data.projects.length : 0;

                if (currentUser?.orgId) {
                    this.subscription = data.subs.find(s => s.orgId === currentUser.orgId);

                    // Try to get org details from subscription first, then fallback to orgs list
                    if (this.subscription && this.subscription.organization) {
                        this.currentOrgName = this.subscription.organization.name;
                        if (this.subscription.organization.parentOrg) {
                            this.parentOrgName = this.subscription.organization.parentOrg.name;
                        }
                    } else {
                        // Fallback: Find org in the orgs list
                        const myOrg = this.organizations.find(o => o.id === currentUser.orgId);
                        if (myOrg) {
                            this.currentOrgName = myOrg.name;
                            if (myOrg.parentOrg) {
                                this.parentOrgName = myOrg.parentOrg.name;
                            }
                        }
                    }
                }
            },
            error: (err) => {
                console.error('Error loading dashboard data', err);
            }
        });
    }

    onLogout() {
        this.authService.signOut();
        this.router.navigate(['/login']);
    }
}
