
import { Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { PlatformService } from '../../../_services/platform.service';
import { ToastrService } from 'ngx-toastr';
import { SubscriptionPlan } from '../../../_models/platform';

@Component({
    selector: 'app-plan-create',
    templateUrl: './plan-create.component.html',
    styleUrls: ['./plan-create.component.css']
})
export class PlanCreateComponent implements OnInit {

    form: FormGroup;
    isLoading = false;
    isEdit = false;

    constructor(
        private fb: FormBuilder,
        private dialogRef: MatDialogRef<PlanCreateComponent>,
        private platformService: PlatformService,
        private toastr: ToastrService,
        @Inject(MAT_DIALOG_DATA) public data: SubscriptionPlan
    ) { }

    ngOnInit(): void {
        this.form = this.fb.group({
            name: ['', Validators.required],
            maxProjects: [1, [Validators.required, Validators.min(0)]],
            maxViews: [2, [Validators.required, Validators.min(0)]],
            maxTags: [100, [Validators.required, Validators.min(0)]],
            maxDevices: [10, [Validators.required, Validators.min(0)]],
            validityDays: [365, [Validators.required, Validators.min(1)]]
        });

        this.form.get('maxProjects').valueChanges.subscribe(val => {
            if (!this.isEdit && this.form.get('maxViews').pristine) {
                this.form.get('maxViews').setValue(val ? val * 2 : 0);
            }
        });

        if (this.data) {
            this.isEdit = true;
            this.form.patchValue(this.data);
        }
    }

    onSave() {
        if (this.form.invalid) return;

        this.isLoading = true;
        const planData = this.form.value;

        let request;
        if (this.isEdit) {
            request = this.platformService.updatePlan(this.data.id, planData);
        } else {
            request = this.platformService.createPlan(planData);
        }

        request.subscribe({
            next: () => {
                this.toastr.success(`Plan ${this.isEdit ? 'updated' : 'created'} successfully`);
                this.isLoading = false;
                this.dialogRef.close(true);
            },
            error: (err) => {
                this.toastr.error(err.error?.message || `Failed to ${this.isEdit ? 'update' : 'create'} plan`);
                this.isLoading = false;
            }
        });
    }

    onCancel() {
        this.dialogRef.close(false);
    }
}
