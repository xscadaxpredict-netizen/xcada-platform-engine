import { Component, OnInit, ViewChild } from '@angular/core';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { MatSort } from '@angular/material/sort';
import { PlatformService } from '../../_services/platform.service';
import { OrgSubscription } from '../../_models/platform';
import { ToastrService } from 'ngx-toastr';

@Component({
    selector: 'app-subscription-list',
    templateUrl: './subscription-list.component.html',
    styleUrls: ['./subscription-list.component.css']
})
export class SubscriptionListComponent implements OnInit {
    displayedColumns = ['organization', 'plan', 'usage', 'period', 'status'];
    dataSource = new MatTableDataSource<OrgSubscription>([]);
    isLoading = false;

    @ViewChild(MatSort) sort: MatSort;

    constructor(
        private platformService: PlatformService,
        private toastr: ToastrService
    ) { }

    ngOnInit(): void {
        this.loadSubscriptions();
    }

    loadSubscriptions() {
        this.isLoading = true;
        this.platformService.getSubscriptions().subscribe({
            next: (subs) => {
                this.dataSource.data = subs;
                this.isLoading = false;
            },
            error: (err) => {
                this.toastr.error('Failed to load subscriptions');
                this.isLoading = false;
            }
        });
    }

    getMaxProjects(sub: OrgSubscription): number {
        return sub.assignedMaxProjects ?? sub.plan?.maxProjects ?? 0;
    }

    getMaxTags(sub: OrgSubscription): number {
        return sub.assignedMaxTags ?? sub.plan?.maxTags ?? 0;
    }

    getMaxDevices(sub: OrgSubscription): number {
        return sub.assignedMaxDevices ?? sub.plan?.maxDevices ?? 0;
    }

    getMaxViews(sub: OrgSubscription): number {
        return sub.assignedMaxViews ?? sub.plan?.maxViews ?? 0;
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

    getUsageText(sub: OrgSubscription): string {
        return `P: ${sub.usedProjects}/${this.getMaxProjects(sub)} | T: ${sub.usedTags}/${this.getMaxTags(sub)} | V: ${sub.usedViews || 0}/${this.getMaxViews(sub)}`;
    }
}
