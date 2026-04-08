import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Organization, SubscriptionPlan } from '../../_models/platform';
import { AuthService } from '../../_services/auth.service';
import { PlatformService } from '../../_services/platform.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-org-create-dialog',
  template: `
    <h1 mat-dialog-title>{{ (isEdit ? 'platform.orgs.edit_title' : 'platform.orgs.add_title') | translate }}</h1>
    <div mat-dialog-content>
      <form [formGroup]="orgForm">
        <!-- Name -->
        <mat-form-field appearance="fill" class="full-width">
          <mat-label>{{ 'platform.orgs.name' | translate }}</mat-label>
          <input matInput formControlName="name" required>
          <mat-error *ngIf="orgForm.get('name')?.hasError('required')">
            {{ 'platform.orgs.name_required' | translate }}
          </mat-error>
        </mat-form-field>

        <!-- Type (Provider or Broker) -->
        <mat-form-field appearance="fill" class="full-width" *ngIf="(isProvider || isBroker)">
          <mat-label>{{ 'platform.orgs.type' | translate }}</mat-label>
          <mat-select formControlName="type" (selectionChange)="onTypeChange()">
            <mat-option value="broker" *ngIf="isProvider">Broker</mat-option>
            <mat-option value="client">Client</mat-option>
          </mat-select>
        </mat-form-field>

        <!-- Parent (Conditional) -->
        <mat-form-field appearance="fill" class="full-width" *ngIf="showParentSelect">
          <mat-label>{{ 'platform.orgs.parent' | translate }}</mat-label>
          <mat-select formControlName="parentOrgId">
            <mat-option [value]="currentUserOrgId">
               {{ 'platform.orgs.parent_self' | translate }} ({{ currentUserName }})
            </mat-option>
            <mat-option *ngFor="let broker of data.brokers" [value]="broker.id">
              {{ broker.name }}
            </mat-option>
          </mat-select>
        </mat-form-field>

            <div *ngIf="!isEdit && !isBroker">
            <div class="section-divider"></div>
            <h3>{{ 'platform.plans.subscription_title' | translate }}</h3>
            
            <mat-form-field appearance="fill" class="full-width">
            <mat-label>{{ 'platform.plans.select_plan' | translate }}</mat-label>
            <mat-select formControlName="planId">
                <mat-option [value]="null">-- {{ 'platform.plans.none' | translate }} --</mat-option>
                <mat-option *ngFor="let plan of data.plans" [value]="plan.id">
                {{ plan.name }} (Max Proj: {{ plan.maxProjects }})
                </mat-option>
            </mat-select>
            </mat-form-field>
            </div>

            <!-- Broker Custom Limits (Always Visible, No Toggle needed visually if forced) -->
            <div *ngIf="isBroker" class="section-container">
                 <div class="section-divider"></div>
                 <h3>Resource Allocation</h3>
                 <p class="subtitle">Define resource limits for this client.</p>
            </div>

            <!-- Custom Limits Fields -->
            <div *ngIf="useCustomLimits && isBroker" class="custom-limits-fields">
                <mat-form-field appearance="fill" class="half-width">
                    <mat-label>Max Projects</mat-label>
                    <input matInput type="number" formControlName="maxProjects" min="0" [max]="getBasePlanLimit('maxProjects')">
                    <mat-hint>Max: {{ getBasePlanLimit('maxProjects') }}</mat-hint>
                    <mat-error *ngIf="orgForm.get('maxProjects')?.hasError('max')">Exceeds plan limit</mat-error>
                </mat-form-field>
                <mat-form-field appearance="fill" class="half-width">
                    <mat-label>Max Devices</mat-label>
                    <input matInput type="number" formControlName="maxDevices" min="0" [max]="getBasePlanLimit('maxDevices')">
                    <mat-hint>Max: {{ getBasePlanLimit('maxDevices') }}</mat-hint>
                    <mat-error *ngIf="orgForm.get('maxDevices')?.hasError('max')">Exceeds plan limit</mat-error>
                </mat-form-field>
                <mat-form-field appearance="fill" class="half-width">
                    <mat-label>Max Tags</mat-label>
                    <input matInput type="number" formControlName="maxTags" min="0" [max]="getBasePlanLimit('maxTags')">
                    <mat-hint>Max: {{ getBasePlanLimit('maxTags') }}</mat-hint>
                    <mat-error *ngIf="orgForm.get('maxTags')?.hasError('max')">Exceeds plan limit</mat-error>
                </mat-form-field>
                <mat-form-field appearance="fill" class="half-width">
                    <mat-label>Max Views</mat-label>
                    <input matInput type="number" formControlName="maxViews" min="0" [max]="getBasePlanLimit('maxViews')">
                    <mat-hint>Max: {{ getBasePlanLimit('maxViews') }}</mat-hint>
                    <mat-error *ngIf="orgForm.get('maxViews')?.hasError('max')">Exceeds plan limit</mat-error>
                </mat-form-field>
            </div>
            <mat-hint *ngIf="isBroker && !useCustomLimits">{{ 'platform.plans.assign_hint' | translate }}</mat-hint>
            <mat-hint *ngIf="isBroker && useCustomLimits">Define specific limits for this client from your available pool.</mat-hint>


        <!-- Custom Start Date (Create or Edit) -->
        <mat-form-field appearance="fill" class="full-width" *ngIf="isEdit || orgForm.get('planId')?.value">
            <mat-label>Subscription Start Date</mat-label>
            <input matInput [matDatepicker]="picker" formControlName="startDate" required>
            <mat-datepicker-toggle matSuffix [for]="picker"></mat-datepicker-toggle>
            <mat-datepicker #picker></mat-datepicker>
            <mat-hint>Modifying this will shift the subscription end date accordingly.</mat-hint>
        </mat-form-field>

      </form>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-button (click)="onCancel()">{{ 'dlg.cancel' | translate }}</button>
      <button mat-raised-button color="primary" (click)="onSubmit()" [disabled]="isLoading">
        {{ (isEdit ? 'platform.common.save' : 'dlg.create') | translate }}
      </button>
    </div>
  `,
  styles: [`
    .full-width { width: 100%; margin-bottom: 10px; }
    .section-divider { 
        height: 1px; 
        background: var(--fuxa-border, #ccc); 
        margin: 15px 0 10px 0; 
    }
    .custom-limits-toggle { margin-bottom: 15px; }
    .custom-limits-fields { display: flex; gap: 10px; flex-wrap: wrap; }
    .half-width { flex: 1; min-width: 120px; }
  `]
})
export class OrgCreateDialogComponent implements OnInit {
  orgForm: FormGroup;
  isLoading = false;

  isProvider = false;
  isBroker = false;
  currentUserOrgId: string;
  currentUserName: string;

  showParentSelect = false;
  isEdit = false;

  brokerCapacity: any = null;

  useCustomLimits = false;

  basePlanLimits: { maxProjects: number, maxDevices: number, maxTags: number, maxViews: number } = { maxProjects: 0, maxDevices: 0, maxTags: 0, maxViews: 0 };
  currentAllocatedLimits: { maxProjects: number, maxDevices: number, maxTags: number, maxViews: number } = { maxProjects: 0, maxDevices: 0, maxTags: 0, maxViews: 0 };

  constructor(
    public dialogRef: MatDialogRef<OrgCreateDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { plans: SubscriptionPlan[], brokers: Organization[], isEdit?: boolean, org?: Organization },
    private fb: FormBuilder,
    private authService: AuthService,
    private platformService: PlatformService,
    private toastr: ToastrService
  ) {
    const user = this.authService.getUserProfile();
    this.isProvider = user?.orgType === 'provider';
    this.isBroker = user?.orgType === 'broker';
    this.currentUserOrgId = user?.orgId;
    this.currentUserName = user?.username || 'Me';

    this.isEdit = !!data.isEdit;

    let initialStartDate = new Date();
    let initialMaxProjects = 0;
    let initialMaxDevices = 0;
    let initialMaxTags = 0;
    let initialMaxViews = 0;

    this.basePlanLimits = { maxProjects: 0, maxDevices: 0, maxTags: 0, maxViews: 0 };

    if (this.isEdit && data.org && data.org['subscriptions'] && data.org['subscriptions'].length > 0) {
      // Find active or latest subscription
      const subs = data.org['subscriptions'];
      const activeSub = subs.find((s: any) => s.status === 'active') || subs[0];
      if (activeSub && activeSub.startAt) {
        initialStartDate = new Date(activeSub.startAt);
      }
      if (activeSub) {
        initialMaxProjects = activeSub.assignedMaxProjects ?? (activeSub.plan?.maxProjects || 0);
        initialMaxDevices = activeSub.assignedMaxDevices ?? (activeSub.plan?.maxDevices || 0);
        initialMaxTags = activeSub.assignedMaxTags ?? (activeSub.plan?.maxTags || 0);
        initialMaxViews = activeSub.assignedMaxViews ?? (activeSub.plan?.maxViews || 0);

        if (activeSub.plan) {
          this.basePlanLimits = {
            maxProjects: activeSub.plan.maxProjects || 0,
            maxDevices: activeSub.plan.maxDevices || 0,
            maxTags: activeSub.plan.maxTags || 0,
            maxViews: activeSub.plan.maxViews || 0
          };
        }

        this.currentAllocatedLimits = {
          maxProjects: initialMaxProjects,
          maxDevices: initialMaxDevices,
          maxTags: initialMaxTags,
          maxViews: initialMaxViews
        };
      }
    }

    this.orgForm = this.fb.group({
      name: [data.org?.name || '', Validators.required],
      type: [data.org?.type || (this.isProvider ? 'client' : 'client'), Validators.required],
      parentOrgId: [data.org?.parentOrgId || this.currentUserOrgId],
      planId: [null],
      startDate: [initialStartDate, Validators.required],
      maxProjects: [initialMaxProjects],
      maxDevices: [initialMaxDevices],
      maxTags: [initialMaxTags],
      maxViews: [initialMaxViews]
    });



    if (this.isBroker) {
      this.loadBrokerCapacity();
      this.useCustomLimits = true; // Force custom limits for Brokers
      // Auto-select first plan as base template if available
      if (this.data.plans && this.data.plans.length > 0) {
        this.orgForm.patchValue({ planId: this.data.plans[0].id });
      }
    }
  }

  ngOnInit(): void {
    console.log('OrgCreateDialog Init. isBroker:', this.isBroker, 'isEdit:', this.isEdit);
    this.updateVisibility();

    // Auto-fill custom limits when plan changes
    this.orgForm.get('planId')?.valueChanges.subscribe(planId => {
      if (!this.useCustomLimits && planId) {
        const plan = this.data.plans.find(p => p.id === planId);
        if (plan) {
          this.orgForm.patchValue({
            maxProjects: plan.maxProjects,
            maxDevices: plan.maxDevices,
            maxTags: plan.maxTags,
            maxViews: plan.maxViews,
          }, { emitEvent: false });
        }
      }
    });
  }

  loadBrokerCapacity() {
    this.platformService.getBrokerCapacity().subscribe({
      next: cap => {
        console.log('Broker Capacity Loaded:', cap);
        this.brokerCapacity = cap;
      },
      error: err => console.error('Failed to load broker capacity', err)
    });
  }

  toggleCustomLimits() {
    this.useCustomLimits = !this.useCustomLimits;
    if (this.useCustomLimits) {
      // If enabling, ensure values are populated from current plan
      const planId = this.orgForm.get('planId')?.value;
      if (planId) {
        const plan = this.data.plans.find(p => p.id === planId);
        if (plan) {
          this.orgForm.patchValue({
            maxProjects: plan.maxProjects,
            maxDevices: plan.maxDevices,
            maxTags: plan.maxTags,
            maxViews: plan.maxViews,
          });
        }
      }
    }
  }

  getSelectedPlanLimit(field: string): number {
    if (this.useCustomLimits) {
      if (field === 'maxProjects') return this.orgForm.get('maxProjects')?.value || 0;
      if (field === 'maxDevices') return this.orgForm.get('maxDevices')?.value || 0;
      if (field === 'maxTags') return this.orgForm.get('maxTags')?.value || 0;
      if (field === 'maxViews') return this.orgForm.get('maxViews')?.value || 0;
    }
    const planId = this.orgForm.get('planId')?.value;
    if (!planId) return 0;
    const plan = this.data.plans.find(p => p.id === planId);
    return plan ? plan[field] : 0;
  }

  getBasePlanLimit(field: string): number {
    if (this.isEdit) {
      if (this.isBroker && this.brokerCapacity) {
        // In edit mode, max limit is the currently unallocated broker capacity + the allocated amount for this org
        let remainingKey: string;
        let baseAssigned: number;

        if (field === 'maxProjects') {
          remainingKey = 'projects';
          baseAssigned = this.currentAllocatedLimits.maxProjects;
        } else if (field === 'maxDevices') {
          remainingKey = 'devices';
          baseAssigned = this.currentAllocatedLimits.maxDevices;
        } else if (field === 'maxTags') {
          remainingKey = 'tags';
          baseAssigned = this.currentAllocatedLimits.maxTags;
        } else if (field === 'maxViews') {
          remainingKey = 'views';
          baseAssigned = this.currentAllocatedLimits.maxViews;
        } else {
          return 0;
        }

        return (this.brokerCapacity.remaining[remainingKey] || 0) + (baseAssigned || 0);
      }

      // If it's edit mode but not a broker (e.g provider), keep original behavior
      if (field === 'maxProjects') return this.basePlanLimits.maxProjects;
      if (field === 'maxDevices') return this.basePlanLimits.maxDevices;
      if (field === 'maxTags') return this.basePlanLimits.maxTags;
      if (field === 'maxViews') return this.basePlanLimits.maxViews;
      return 0;
    } else {
      if (this.isBroker && this.brokerCapacity) {
        if (field === 'maxProjects') return this.brokerCapacity.remaining.projects || 0;
        if (field === 'maxDevices') return this.brokerCapacity.remaining.devices || 0;
        if (field === 'maxTags') return this.brokerCapacity.remaining.tags || 0;
        if (field === 'maxViews') return this.brokerCapacity.remaining.views || 0;
      }
      const planId = this.orgForm.get('planId')?.value;
      if (!planId) return 0;
      const plan = this.data.plans.find(p => p.id === planId);
      return plan ? plan[field] : 0;
    }
  }

  getCapacityColor(resource: string): string {
    return this.willExceed(resource) ? 'warn' : 'primary';
  }

  getNewAllocation(resource: string): number {
    if (!this.useCustomLimits) return this.getSelectedPlanLimit(resource === 'projects' ? 'maxProjects' : (resource === 'devices' ? 'maxDevices' : (resource === 'tags' ? 'maxTags' : 'maxViews')));
    if (resource === 'projects') return this.orgForm.get('maxProjects')?.value || 0;
    if (resource === 'devices') return this.orgForm.get('maxDevices')?.value || 0;
    if (resource === 'tags') return this.orgForm.get('maxTags')?.value || 0;
    if (resource === 'views') return this.orgForm.get('maxViews')?.value || 0;
    return 0;
  }

  getProjectedPercent(resource: string): number {
    if (!this.brokerCapacity) return 0;
    const total = this.brokerCapacity.total[resource];
    if (total === 0) return 100;

    let previousAllocation = 0;
    if (this.isEdit && this.data.org && this.data.org['subscriptions'] && this.data.org['subscriptions'].length > 0) {
      const subs = this.data.org['subscriptions'];
      const activeSub = subs.find((s: any) => s.status === 'active') || subs[0];
      if (activeSub) {
        if (resource === 'projects') previousAllocation = activeSub.assignedMaxProjects ?? 0;
        if (resource === 'devices') previousAllocation = activeSub.assignedMaxDevices ?? 0;
        if (resource === 'tags') previousAllocation = activeSub.assignedMaxTags ?? 0;
        if (resource === 'views') previousAllocation = activeSub.assignedMaxViews ?? 0;
      }
    }

    const used = this.brokerCapacity.used[resource];
    const allocating = this.getNewAllocation(resource);
    return Math.min(((used - previousAllocation + allocating) / total) * 100, 100);
  }

  getRemainingAfterAllocation(resource: string): number {
    if (!this.brokerCapacity) return 0;

    let remainingKey = resource;
    // The resource parameter matches the API keys directly ('projects', 'devices', 'tags')
    // so we don't need to transform it.

    const remaining = this.brokerCapacity.remaining[remainingKey];
    const allocating = this.getNewAllocation(resource);

    let previousAllocation = 0;
    if (this.isEdit && this.data.org && this.data.org['subscriptions'] && this.data.org['subscriptions'].length > 0) {
      const subs = this.data.org['subscriptions'];
      const activeSub = subs.find((s: any) => s.status === 'active') || subs[0];
      if (activeSub) {
        if (resource === 'projects') previousAllocation = activeSub.assignedMaxProjects ?? 0;
        if (resource === 'devices') previousAllocation = activeSub.assignedMaxDevices ?? 0;
        if (resource === 'tags') previousAllocation = activeSub.assignedMaxTags ?? 0;
        if (resource === 'views') previousAllocation = activeSub.assignedMaxViews ?? 0;
      }
    }

    return remaining + previousAllocation - allocating;
  }

  willExceed(resource: string): boolean {
    return this.getRemainingAfterAllocation(resource) < 0;
  }

  onTypeChange() {
    this.updateVisibility();
  }

  updateVisibility() {
    const type = this.orgForm.get('type')?.value;

    if (this.isProvider) {
      if (type === 'client') {
        this.showParentSelect = true; // Can choose Broker or Self
        if (!this.orgForm.get('parentOrgId')?.value) {
          this.orgForm.patchValue({ parentOrgId: this.currentUserOrgId });
        }
      } else {
        this.showParentSelect = false; // Broker is always direct child of Provider
        if (!this.isEdit) this.orgForm.patchValue({ parentOrgId: this.currentUserOrgId });
      }
    } else {
      // Broker logic: Can create Client OR Broker (sub-broker)
      // Parent is strictly Self
      this.showParentSelect = false;

      // If opening for first time, enable Type selection
      // Note: We need to enable the Type dropdown in the template!
      if (!this.isEdit) {
        // Default to client, but allow change
        if (!this.orgForm.get('parentOrgId')?.value && this.currentUserOrgId) {
          this.orgForm.patchValue({ parentOrgId: this.currentUserOrgId });
        }
        if (!this.orgForm.get('type')?.value) {
          this.orgForm.patchValue({ type: 'client' });
        }
      }
    }
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onSubmit(): void {
    if (this.orgForm.invalid) {
      this.orgForm.markAllAsTouched();
      if (this.useCustomLimits) {
        if (this.orgForm.get('maxProjects')?.hasError('max')) {
          this.toastr.error('Limit reached. You do not have enough projects in your balance.');
          return;
        }
        if (this.orgForm.get('maxDevices')?.hasError('max')) {
          this.toastr.error('Limit reached. You do not have enough devices in your balance.');
          return;
        }
        if (this.orgForm.get('maxTags')?.hasError('max')) {
          this.toastr.error('Limit reached. You do not have enough tags in your balance.');
          return;
        }
        if (this.orgForm.get('maxViews')?.hasError('max')) {
          this.toastr.error('Limit reached. You do not have enough views in your balance.');
          return;
        }
      }
      this.toastr.error('Please fix errors in the form.');
      return;
    }

    const formVal = this.orgForm.value;

    if (this.useCustomLimits) {
      const pLimit = this.getBasePlanLimit('maxProjects');
      const dLimit = this.getBasePlanLimit('maxDevices');
      const tLimit = this.getBasePlanLimit('maxTags');
      const vLimit = this.getBasePlanLimit('maxViews');

      if (formVal.maxProjects > pLimit || formVal.maxDevices > dLimit || formVal.maxTags > tLimit || formVal.maxViews > vLimit) {
        this.toastr.error('Custom limits cannot exceed the base plan limits or available balance.');
        return;
      }
    }

    // Frontend Check for Brokers (both create and edit)
    if (this.isBroker) {
      if (this.willExceed('projects')) {
        this.toastr.error('Limit reached. You do not have enough projects in your balance.');
        return;
      }
      if (this.willExceed('devices')) {
        this.toastr.error('Limit reached. You do not have enough devices in your balance.');
        return;
      }
      if (this.willExceed('tags')) {
        this.toastr.error('Limit reached. You do not have enough tags in your balance.');
        return;
      }
      if (this.willExceed('views')) {
        this.toastr.error('Limit reached. You do not have enough views in your balance.');
        return;
      }
    }

    this.isLoading = true;

    let payload: any = {
      name: formVal.name,
      type: formVal.type,
      parentOrgId: formVal.parentOrgId,
      startDate: formVal.startDate
    };

    if (!this.isEdit) {
      payload.planId = formVal.planId;
    }

    if (this.useCustomLimits) {
      payload.customLimits = {
        maxProjects: formVal.maxProjects,
        maxDevices: formVal.maxDevices,
        maxTags: formVal.maxTags,
        maxViews: formVal.maxViews
      };
    }

    if (this.isEdit && this.data.org) {
      // Edit Mode
      this.platformService.updateOrganization(this.data.org.id, payload).subscribe({
        next: (res) => {
          this.isLoading = false;
          this.platformService.capacityReload$.next();
          this.dialogRef.close(res);
        },
        error: (err) => {
          console.error(err);
          this.isLoading = false;
          this.toastr.error('Error updating organization: ' + (err.error?.message || err.message));
        }
      });
    } else {
      // Create Mode
      this.platformService.createOrganization(payload).subscribe({
        next: (res) => {
          this.isLoading = false;
          this.platformService.capacityReload$.next();
          this.dialogRef.close(res);
        },
        error: (err) => {
          console.error(err);
          this.isLoading = false;
          this.toastr.error('Error creating organization: ' + (err.error?.message || err.message));
        }
      });
    }
  }
}

