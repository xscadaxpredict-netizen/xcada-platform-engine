import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ProjectService } from '../../_services/project.service';
import { PlatformService } from '../../_services/platform.service';
import { AuthService } from '../../_services/auth.service';
import { ToastrService } from 'ngx-toastr';

@Component({
    selector: 'app-project-dialog',
    templateUrl: './project-dialog.component.html'
})
export class ProjectDialogComponent implements OnInit {
    form: FormGroup;
    isEdit = false;
    isSubmitting = false;
    orgId: string;

    // Capacity info
    capacity: any = null;
    isLoadingCapacity = false;
    isProvider = false;

    constructor(
        public dialogRef: MatDialogRef<ProjectDialogComponent>,
        @Inject(MAT_DIALOG_DATA) public data: any,
        private fb: FormBuilder,
        private projectService: ProjectService,
        private platformService: PlatformService,
        private authService: AuthService,
        private toastr: ToastrService
    ) {
        this.isEdit = data.isEdit;
        this.orgId = data.orgId;

        const user = this.authService.getUserProfile();
        this.isProvider = user?.orgType === 'provider';

        this.form = this.fb.group({
            name: [data.project?.name || '', Validators.required],
            maxTags: [data.project?.maxTags || 0, [Validators.required, Validators.min(0)]],
            maxDevices: [data.project?.maxDevices || 0, [Validators.required, Validators.min(0)]],
            maxViews: [data.project?.maxViews || 2, [Validators.required, Validators.min(0)]]
        });
    }

    ngOnInit(): void {
        this.loadCapacity();
    }

    loadCapacity() {
        if (this.isProvider) return;

        this.isLoadingCapacity = true;
        this.platformService.getBrokerCapacity().subscribe({
            next: (cap) => {
                this.capacity = cap;
                this.isLoadingCapacity = false;
                // Add custom validators if capacity is loaded
                if (!this.isEdit) {
                    this.form.get('maxTags').addValidators(Validators.max(cap.remaining.tags));
                    this.form.get('maxDevices').addValidators(Validators.max(cap.remaining.devices));
                    this.form.get('maxViews').addValidators(Validators.max(cap.remaining.views));
                    this.form.updateValueAndValidity();
                }
            },
            error: () => {
                this.isLoadingCapacity = false;
                this.toastr.error('Failed to load organization capacity');
            }
        });
    }

    get remainingTags() {
        if (this.isProvider) return Infinity;
        return this.capacity?.remaining?.tags || 0;
    }

    get remainingDevices() {
        if (this.isProvider) return Infinity;
        return this.capacity?.remaining?.devices || 0;
    }

    get remainingViews() {
        if (this.isProvider) return Infinity;
        return this.capacity?.remaining?.views || 0;
    }

    get remainingProjects() {
        if (this.isProvider) return Infinity;
        return this.capacity?.remaining?.projects || 0;
    }

    onSubmit() {
        if (this.form.invalid) return;

        this.isSubmitting = true;

        const payload = {
            ...this.form.value,
            orgId: this.orgId
        };

        if (this.isEdit) {
            this.projectService.update(this.data.project.id, payload).subscribe({
                next: () => {
                    this.isSubmitting = false;
                    this.platformService.capacityReload$.next();
                    this.dialogRef.close(true);
                },
                error: (err) => {
                    this.isSubmitting = false;
                    this.toastr.error('Failed to update project: ' + (err.error?.message || err.message));
                }
            });
        } else {
            this.projectService.create(payload).subscribe({
                next: () => {
                    this.isSubmitting = false;
                    this.platformService.capacityReload$.next();
                    this.dialogRef.close(true);
                },
                error: (err) => {
                    this.isSubmitting = false;
                    this.toastr.error('Failed to create project: ' + (err.error?.message || err.message));
                }
            });
        }
    }

    onCancel(): void {
        this.dialogRef.close();
    }
}
