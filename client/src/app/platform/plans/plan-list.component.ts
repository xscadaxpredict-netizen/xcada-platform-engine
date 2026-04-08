import { Component, OnInit, ViewChild } from '@angular/core';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { MatSort } from '@angular/material/sort';
import { PlatformService } from '../../_services/platform.service';
import { SubscriptionPlan } from '../../_models/platform';
import { ToastrService } from 'ngx-toastr';
import { MatDialog } from '@angular/material/dialog';
import { PlanCreateComponent } from './plan-create/plan-create.component';
import { AuthService } from '../../_services/auth.service';
import { ConfirmDialogComponent } from '../../gui-helpers/confirm-dialog/confirm-dialog.component';

@Component({
    selector: 'app-plan-list',
    templateUrl: './plan-list.component.html',
    styleUrls: ['./plan-list.component.css']
})
export class PlanListComponent implements OnInit {
    displayedColumns = ['name', 'projects', 'tags', 'devices', 'actions'];
    dataSource = new MatTableDataSource<SubscriptionPlan>([]);
    isLoading = false;

    @ViewChild(MatSort) sort: MatSort;

    constructor(
        private platformService: PlatformService,
        private toastr: ToastrService,
        private dialog: MatDialog,
        private authService: AuthService
    ) { }

    ngOnInit(): void {
        this.loadPlans();
    }

    ngAfterViewInit() {
        this.dataSource.sort = this.sort;
    }

    loadPlans() {
        this.isLoading = true;
        this.platformService.getPlans().subscribe({
            next: (plans) => {
                this.dataSource.data = plans;
                this.isLoading = false;
            },
            error: (err) => {
                this.toastr.error('Failed to load plans');
                this.isLoading = false;
            }
        });
    }

    get isAdmin(): boolean {
        const user = this.authService.getUserProfile();
        return user?.orgType === 'provider';
    }

    onCreatePlan() {
        const dialogRef = this.dialog.open(PlanCreateComponent, {
            width: '600px',
            disableClose: true
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.loadPlans();
            }
        });
    }

    onEditPlan(plan: SubscriptionPlan) {
        const dialogRef = this.dialog.open(PlanCreateComponent, {
            width: '600px',
            disableClose: true,
            data: plan
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.loadPlans();
            }
        });
    }

    onDeletePlan(plan: SubscriptionPlan) {
        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: { msg: `Are you sure you want to delete plan '${plan.name}'?` },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.platformService.deletePlan(plan.id).subscribe({
                    next: () => {
                        this.toastr.success('Plan deleted successfully');
                        this.loadPlans();
                    },
                    error: (err) => {
                        this.toastr.error(err.error?.message || 'Failed to delete plan');
                    }
                });
            }
        });
    }
}
