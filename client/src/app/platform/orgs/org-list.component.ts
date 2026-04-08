import { Component, OnInit, ViewChild } from '@angular/core';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { MatSort } from '@angular/material/sort';
import { MatDialog } from '@angular/material/dialog';
import { PlatformService } from '../../_services/platform.service';
import { Organization, OrgSubscription } from '../../_models/platform';
import { TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { ConfirmDialogComponent } from '../../gui-helpers/confirm-dialog/confirm-dialog.component';
import { OrgCreateDialogComponent } from './org-create-dialog.component';
import { SubscriptionAssignDialogComponent } from '../subscriptions/subscription-assign-dialog.component';
import { AuthService } from '../../_services/auth.service';
import { OrgDetailDialogComponent } from './org-detail-dialog.component';

@Component({
    selector: 'app-org-list',
    templateUrl: './org-list.component.html',
    styleUrls: ['./org-list.component.css']
})
export class OrganizationListComponent implements OnInit {
    displayedColumns = ['name', 'type', 'status', 'parent', 'subscription', 'actions'];
    dataSource = new MatTableDataSource<Organization>([]);
    isLoading = false;
    currentOrgId: string;

    @ViewChild(MatSort) sort: MatSort;

    constructor(
        private platformService: PlatformService,
        private translateService: TranslateService,
        private toastr: ToastrService,
        private dialog: MatDialog,
        private authService: AuthService
    ) { }

    ngOnInit(): void {
        const user = this.authService.getUserProfile();
        this.currentOrgId = user?.orgId;
        this.loadOrganizations();
    }

    ngAfterViewInit() {
        this.dataSource.sort = this.sort;
    }

    get isProvider(): boolean {
        const user = this.authService.getUserProfile();
        return user?.orgType === 'provider' || !user?.orgId;
    }

    get isBroker(): boolean {
        const user = this.authService.getUserProfile();
        return user?.orgType === 'broker';
    }

    get canCreateOrg(): boolean {
        const user = this.authService.getUserProfile();
        const type = user?.orgType?.toLowerCase();
        return type === 'provider' || type === 'broker';
    }

    loadOrganizations() {
        this.isLoading = true;
        this.platformService.getOrganizations().subscribe({
            next: (orgs) => {
                this.dataSource.data = orgs;
                this.isLoading = false;
            },
            error: (err) => {
                this.toastr.error('Failed to load organizations');
                this.isLoading = false;
            }
        });
    }

    private fetchPlansAndBrokers(cb: (plans: any[], brokers: any[]) => void) {
        this.isLoading = true;
        this.platformService.getPlans().subscribe({
            next: (plans) => {
                if (this.isProvider) {
                    this.platformService.getOrganizations().subscribe(allOrgs => {
                        const brokers = allOrgs.filter(o => o.type === 'broker');
                        this.isLoading = false;
                        cb(plans, brokers);
                    });
                } else {
                    this.isLoading = false;
                    cb(plans, []);
                }
            },
            error: (err) => {
                this.isLoading = false;
                this.toastr.error('Failed to load data');
            }
        });
    }

    onAddOrganization() {
        this.fetchPlansAndBrokers((plans, brokers) => {
            const dialogRef = this.dialog.open(OrgCreateDialogComponent, {
                width: '500px',
                data: { plans, brokers, isEdit: false }
            });

            dialogRef.afterClosed().subscribe(result => {
                if (result) {
                    this.toastr.success('Organization created successfully');
                    this.loadOrganizations();
                }
            });
        });
    }

    onEditOrg(org: Organization) {
        this.fetchPlansAndBrokers((plans, brokers) => {
            const dialogRef = this.dialog.open(OrgCreateDialogComponent, {
                width: '500px',
                data: { plans, brokers, isEdit: true, org }
            });

            dialogRef.afterClosed().subscribe(result => {
                if (result) {
                    this.toastr.success('Organization updated successfully');
                    this.loadOrganizations();
                }
            });
        });
    }

    onDeleteOrg(org: Organization) {
        const msg = `Are you sure you want to delete ${org.name}? This cannot be undone.`;
        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: { msg: msg },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.platformService.deleteOrganization(org.id).subscribe({
                    next: () => {
                        this.toastr.success('Organization deleted successfully');
                        this.platformService.capacityReload$.next();
                        this.loadOrganizations();
                    },
                    error: (err) => this.toastr.error('Delete failed: ' + (err.error?.message || err.message))
                });
            }
        });
    }

    onToggleStatus(org: Organization) {
        const newStatus = org.status === 'active' ? 'suspended' : 'active';
        const msg = `Are you sure you want to ${newStatus === 'suspended' ? 'suspend' : 'activate'} ${org.name}?`;

        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: { msg: msg },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.platformService.updateOrganizationStatus(org.id, newStatus).subscribe({
                    next: () => {
                        this.toastr.success(`Organization ${newStatus === 'active' ? 'activated' : 'suspended'}`);
                        this.platformService.capacityReload$.next();
                        this.loadOrganizations();
                    },
                    error: (err) => this.toastr.error('Status update failed')
                });
            }
        });
    }

    // Subscription Management Helpers
    getActiveSubscription(org: any): OrgSubscription | null {
        if (!org.subscriptions || org.subscriptions.length === 0) return null;
        const actives = org.subscriptions.filter(s => s.status === 'active');
        if (actives.length > 0) return actives[0];
        const suspended = org.subscriptions.filter(s => s.status === 'suspended');
        if (suspended.length > 0) return suspended[0];
        return org.subscriptions[0];
    }

    isCustomPlan(sub: OrgSubscription): boolean {
        return sub.assignedMaxProjects != null ||
            sub.assignedMaxTags != null ||
            sub.assignedMaxDevices != null;
    }

    getPlanName(sub: OrgSubscription): string {
        if (this.isCustomPlan(sub)) {
            return `Custom (${sub.plan?.name || 'Allocation'})`;
        }
        return sub.plan?.name || 'Unknown Plan';
    }

    onAssignSubscription(org: Organization) {
        const active = this.getActiveSubscription(org);
        if (active) {
            this.toastr.warning('Organization already has a subscription. Use Upgrade to change plan.');
            return;
        }
        this.openSubscriptionDialog(org);
    }

    onUpgradeSubscription(org: Organization) {
        this.openSubscriptionDialog(org);
    }

    private openSubscriptionDialog(org: Organization) {
        this.isLoading = true;
        this.platformService.getPlans().subscribe({
            next: (plans) => {
                this.isLoading = false;
                const dialogRef = this.dialog.open(SubscriptionAssignDialogComponent, {
                    width: '500px',
                    data: { orgId: org.id, plans }
                });

                dialogRef.afterClosed().subscribe(result => {
                    if (result) {
                        this.toastr.success('Subscription assigned successfully');
                        this.loadOrganizations();
                    }
                });
            },
            error: (err) => {
                this.isLoading = false;
                this.toastr.error('Failed to load plans');
            }
        });
    }

    onViewDetails(org: Organization) {
        const dialogRef = this.dialog.open(OrgDetailDialogComponent, {
            width: '600px',
            data: { org: org, platformService: this.platformService }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.loadOrganizations();
            }
        });
    }
}
