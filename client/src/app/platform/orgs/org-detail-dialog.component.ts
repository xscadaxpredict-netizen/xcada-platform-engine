import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialog } from '@angular/material/dialog';
import { Organization, OrgSubscription } from '../../_models/platform';
import { PlatformService } from '../../_services/platform.service';
import { ToastrService } from 'ngx-toastr';

import { AuthService } from '../../_services/auth.service';
import { ConfirmDialogComponent } from '../../gui-helpers/confirm-dialog/confirm-dialog.component';

@Component({
    selector: 'app-org-detail-dialog',
    templateUrl: './org-detail-dialog.component.html',
    styleUrls: ['./org-list.component.css']
})
export class OrgDetailDialogComponent implements OnInit {
    isModified = false;

    constructor(
        public dialogRef: MatDialogRef<OrgDetailDialogComponent>,
        @Inject(MAT_DIALOG_DATA) public data: { org: Organization, platformService: PlatformService },
        private toastr: ToastrService,
        private authService: AuthService,
        private dialog: MatDialog
    ) { }

    ngOnInit(): void {
    }

    onClose(): void {
        this.dialogRef.close(this.isModified);
    }

    getActiveSubscription(org: Organization): OrgSubscription | null {
        if (!org.subscriptions || org.subscriptions.length === 0) return null;
        const actives = org.subscriptions.filter(s => s.status === 'active');
        if (actives.length > 0) return actives[0];
        const suspended = org.subscriptions.filter(s => s.status === 'suspended');
        if (suspended.length > 0) return suspended[0];
        return org.subscriptions[0];
    }

    get canManageSubscription(): boolean {
        const user = this.authService.getUserProfile();
        // Provider or Broker (who is parent of this org)
        if (user?.orgType === 'provider') return true;
        if (user?.orgType === 'broker' && this.data.org.parentOrgId === user.orgId) return true;
        return false;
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

    onSuspendSubscription(sub: OrgSubscription): void {
        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: { msg: 'Are you sure you want to suspend this subscription? The organization will lose access immediately.' },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.updateSubscription(sub, 'suspended');
            }
        });
    }

    onActivateSubscription(sub: OrgSubscription): void {
        this.updateSubscription(sub, 'active');
    }

    private updateSubscription(sub: OrgSubscription, status: string): void {
        this.data.platformService.updateSubscription(sub.id, { status }).subscribe({
            next: (updated) => {
                this.toastr.success(`Subscription ${status} successfully.`);
                this.data.platformService.capacityReload$.next();
                // Update local state
                sub.status = status;
                this.isModified = true;
            },
            error: (err) => this.toastr.error('Failed to update subscription.')
        });
    }
}
