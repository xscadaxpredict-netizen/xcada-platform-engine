
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { SubscriptionPlan } from '../../_models/platform';
import { PlatformService } from '../../_services/platform.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-subscription-assign-dialog',
  template: `
    <h1 mat-dialog-title>Assign Subscription</h1>
    <div mat-dialog-content>
      <form [formGroup]="subForm">
        <mat-form-field appearance="fill" class="full-width">
          <mat-label>Select Plan</mat-label>
          <mat-select formControlName="planId" required>
            <mat-option *ngFor="let plan of data.plans" [value]="plan.id">
              {{ plan.name }} (Max Proj: {{ plan.maxProjects }})
            </mat-option>
          </mat-select>
        </mat-form-field>

        <div class="row">
             <mat-form-field appearance="fill" class="half-width">
                <mat-label>Start Date</mat-label>
                <input matInput type="date" formControlName="startAt">
             </mat-form-field>
             <mat-form-field appearance="fill" class="half-width">
                <mat-label>End Date</mat-label>
                <input matInput type="date" formControlName="endAt">
             </mat-form-field>
        </div>
      </form>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-button (click)="onCancel()">Cancel</button>
      <button mat-raised-button color="primary" (click)="onSubmit()" [disabled]="subForm.invalid || isLoading">
        Assign
      </button>
    </div>
  `,
  styles: [`
    .full-width { width: 100%; }
    .half-width { width: 48%; display: inline-block; margin-right: 2%; }
    .half-width:last-child { margin-right: 0; }
    .row { display: flex; justify-content: space-between; }
  `]
})
export class SubscriptionAssignDialogComponent implements OnInit {
  subForm: FormGroup;
  isLoading = false;

  constructor(
    public dialogRef: MatDialogRef<SubscriptionAssignDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { orgId: string, plans: SubscriptionPlan[] },
    private fb: FormBuilder,
    private platformService: PlatformService,
    private toastr: ToastrService
  ) {
    // Default 1 year
    const start = new Date();
    const end = new Date();
    end.setFullYear(end.getFullYear() + 1);

    this.subForm = this.fb.group({
      planId: ['', Validators.required],
      startAt: [start.toISOString().split('T')[0], Validators.required],
      endAt: [end.toISOString().split('T')[0], Validators.required]
    });
  }

  ngOnInit(): void {
    this.subForm.get('planId')?.valueChanges.subscribe(planId => {
      const plan = this.data.plans.find(p => p.id === planId);
      if (plan) {
        const validity = plan.validityDays || 365;

        const startVal = this.subForm.get('startAt')?.value;
        if (startVal) {
          const startDate = new Date(startVal);
          const endDate = new Date(startDate);
          endDate.setDate(endDate.getDate() + validity);

          this.subForm.patchValue({
            endAt: endDate.toISOString().split('T')[0]
          });
        }
      }
    });
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onSubmit(): void {
    if (this.subForm.valid) {
      this.isLoading = true;
      const val = this.subForm.value;
      const payload = {
        orgId: this.data.orgId,
        planId: val.planId,
        startAt: new Date(val.startAt),
        endAt: new Date(val.endAt)
      };

      this.platformService.assignSubscription(payload).subscribe({
        next: (res) => {
          this.isLoading = false;
          this.platformService.capacityReload$.next();
          this.dialogRef.close(res);
        },
        error: (err) => {
          console.error(err);
          this.isLoading = false;
          this.toastr.error('Error assigning subscription: ' + (err.error?.message || err.message));
        }
      });
    }
  }
}
