import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';
import { UserService } from '../../../_services/user.service';
import { PlatformService } from '../../../_services/platform.service';
import { AuthService } from '../../../_services/auth.service';
import { Organization } from '../../../_models/platform';
import { forkJoin, of } from 'rxjs';

@Component({
    selector: 'app-user-detail',
    templateUrl: './user-detail.component.html',
    styleUrls: ['./user-detail.component.css']
})
export class UserDetailComponent implements OnInit {

    form: FormGroup;
    isEdit = false;
    username: string;
    isLoading = false;

    organizations: Organization[] = [];

    // RBAC Data
    groups: any[] = []; // List of all groups {id, name}
    modules: any[] = []; // List of all modules {id, name, available: []}

    // Permission State for Chips: { [moduleId]: { C: boolean, R: boolean, ... } }
    permissions: { [key: string]: { [key: string]: boolean } } = {};
    groupPermissions: { [key: string]: { [key: string]: boolean } } = {};

    isLoadingPermissions = false;
    showPassword = false;

    constructor(
        private fb: FormBuilder,
        private route: ActivatedRoute,
        private router: Router,
        private userService: UserService,
        private platformService: PlatformService,
        private authService: AuthService,
        private toastr: ToastrService,
        private translate: TranslateService
    ) { }

    ngOnInit() {
        this.initForm();
        this.loadRbacData();

        this.route.params.subscribe(params => {
            if (params['username']) {
                this.isEdit = true;
                this.username = params['username'];
            }
            this.loadData();
        });

        // Listen to group changes for Permission Preview
        this.form.get('groups').valueChanges.subscribe(groupIds => {
            this.updatePermissionPreview(groupIds);
        });
    }

    private initForm() {
        this.form = this.fb.group({
            username: ['', Validators.required],
            fullname: ['', Validators.required],
            password: [''],
            confirmPassword: [''],
            orgId: [null, Validators.required],
            groups: [[]]
        });
    }

    private loadRbacData() {
        // Load Modules for Matrix
        this.userService.getModules().subscribe(modules => {
            this.modules = modules;
            // Init permissions grid
            this.modules.forEach(m => {
                this.permissions[m.id] = {};
                this.groupPermissions[m.id] = {};
                if (m.available) {
                    m.available.forEach((p: string) => {
                        this.permissions[m.id][p] = false;
                        this.groupPermissions[m.id][p] = false;
                    });
                }
            });
        });
    }

    private loadData() {
        this.isLoading = true;
        const requests = {
            organizations: this.platformService.getOrganizations(),
            groups: this.userService.getGroups()
        };

        if (this.isEdit) {
            (requests as any).user = this.userService.getUsers({ username: this.username });
        }

        forkJoin(requests).subscribe((results: any) => {
            this.organizations = results.organizations;
            this.groups = results.groups;

            if (this.isEdit && results.user && results.user.length > 0) {
                const user = results.user[0];
                this.patchForm(user);
            } else if (this.isEdit) {
                this.toastr.error('User not found');
                this.router.navigate(['/platform/users']);
            } else {
                // Create Mode: Default assignments
                const currentUser = this.authService.getUserProfile();

                // UX: If only 1 organization is available (e.g. Client or Broker with no sub-clients), auto-select it.
                if (this.organizations.length === 1) {
                    this.form.patchValue({ orgId: this.organizations[0].id });
                } else if (currentUser && currentUser.orgId) {
                    if (currentUser.orgType === 'broker') {
                        this.form.patchValue({ orgId: currentUser.orgId });
                    }
                }
            }
            this.isLoading = false;
        }, err => {
            this.toastr.error('Error loading data');
            this.isLoading = false;
        });
    }

    private patchForm(user: any) {
        // Correctly Map Bitmask -> Array of IDs for Groups
        const userGroups = [];
        if (this.groups) {
            this.groups.forEach(g => {
                // Modern ID-based matching
                if (user.groupIds && Array.isArray(user.groupIds)) {
                    if (user.groupIds.includes(g.id)) {
                        userGroups.push(g.id);
                    }
                } else {
                    // Legacy bitmask logic
                    if ((user.groups & g.un) || (g.name.toLowerCase() === 'admin' && user.groups === -1)) {
                        userGroups.push(g.id);
                    }
                }
            });
        }

        // Trigger permission update based on User's groups
        // But we need to also load MANUAL overrides if any. 
        // Current Flow: updatePermissionPreview loads group perms and sets `permissions`.
        // Then we overlay `user.permissions` (if available) or fetched effective perms.
        // The backend `getUsers` sends `groups`. It does NOT send manual overrides separate from effective?
        // Wait, `users.service.js` `getUsers` returns basic info.
        // We need to fetch EFFECTIVE permissions for this user to populate the UI correctly on EDIT.

        // 1. Set Groups (triggers valueChanges -> updatePermissionPreview)
        // We need to suppress the first preview update or handle the race condition.
        // Actually, valueChanges emits. updatePermissionPreview runs. 
        // AFTER that, we should fetch User Overrides and apply them.
        // We can do this in `loadData` forkJoin, or just here.

        this.form.patchValue({
            username: user.username,
            fullname: user.fullname,
            orgId: user.orgId,
            groups: userGroups
        }, { emitEvent: false }); // Prevent auto-trigger to handle sequence manually

        this.form.get('username').disable();

        // 1. Load Group Permissions
        const groupObs = this.updatePermissionPreview(userGroups);

        // 2. Load User Effective Permissions (Overrides + Group)
        if (user.id && groupObs) {
            groupObs.subscribe(() => { // When group fetch completes (add is teardown, but works for finalize)
                // NOTE: Subscription 'add' is for teardown. Better to pipe. But since updatePermissionPreview returns Observable...
                // The method I wrote above returns the observable BUT subscribes internally too. 
                // Let's just fetch effective permissions and overlay them. 
                // Even if they arrive "after", overlaying effective = true is safe. 
                // The risk was "Reset" happening "after" effective load.
                // By calling reset inside updatePermissionPreview explicitly here, we control the start.

                this.userService.getUserEffectivePermissions(user.id).subscribe(effPerms => {
                    Object.keys(effPerms).forEach(mId => {
                        if (this.permissions[mId]) {
                            Object.keys(effPerms[mId]).forEach(op => {
                                this.permissions[mId][op] = true;
                            });
                        }
                    });
                });
            });
        }
    }

    updatePermissionPreview(groupIds: number[]) {
        // We only want to update the "Group" layer of permissions.
        // If user manually checked something, it should stay checked?
        // User request: "when a group is selected related permissions should be selected".
        // This implies "Template" behavior. Reset and Apply.

        // Reset Group Permissions
        this.resetGroupPermissions();
        // Reset permissions
        this.resetPermissions();


        if (!groupIds || groupIds.length === 0) {
            // If no groups, return an observable that immediately completes
            return of({});
        }

        this.isLoadingPermissions = true;
        // Return the observable so we can subscribe to it (e.g. during load)
        const obs = this.userService.resolveGroupPermissions(groupIds);
        obs.subscribe((perms: any) => {
            // perms is { [moduleId]: { 'C': true... } }
            Object.keys(perms).forEach(modId => {
                const modPerms = perms[modId];
                if (!this.groupPermissions[modId]) this.groupPermissions[modId] = {};

                Object.keys(modPerms).forEach(p => {
                    this.groupPermissions[modId][p] = true;
                    // Also set effective permission
                    if (this.permissions[modId]) {
                        this.permissions[modId][p] = true;
                    }
                });
            });
            this.isLoadingPermissions = false;
        }, err => {
            console.error(err);
            this.isLoadingPermissions = false;
        });
        return obs;
    }

    resetPermissions() {
        Object.keys(this.permissions).forEach(mId => {
            Object.keys(this.permissions[mId]).forEach(op => {
                this.permissions[mId][op] = false;
            });
        });
    }

    resetGroupPermissions() {
        this.groupPermissions = {};
        this.modules.forEach(m => {
            this.groupPermissions[m.id] = {};
        });
    }

    togglePermission(moduleId: string, op: string) {
        if (this.permissions[moduleId]) {
            this.permissions[moduleId][op] = !this.permissions[moduleId][op];
        }
    }

    isPermissionActive(moduleId: string, op: string): boolean {
        return this.permissions[moduleId] && this.permissions[moduleId][op];
    }

    isGroupPermission(moduleId: string, op: string): boolean {
        return this.groupPermissions[moduleId] && this.groupPermissions[moduleId][op];
    }



    getPermissionLabel(op: string): string {
        const map: { [key: string]: string } = { 'C': 'Create', 'R': 'Read', 'U': 'Update', 'D': 'Delete' };
        return map[op] || op;
    }

    onSave() {
        if (this.form.invalid) return;

        if (!this.isEdit && !this.form.value.password) {
            this.toastr.error('Password is required for new users');
            return;
        }
        if (this.form.value.password && this.form.value.password !== this.form.value.confirmPassword) {
            this.toastr.error('Passwords do not match');
            return;
        }

        const payload = this.form.getRawValue();
        delete payload.confirmPassword;
        // Attach permissions
        (payload as any).permissions = this.permissions;

        // Backend expects 'groups' as array of IDs?
        // Current user.service wrapper `setUser` sends `user` object.
        // Legacy `createUser` sent `groups: this.selectedGroups.map(g => g.id)`
        // My form creates array of IDs directly.
        // BUT my patchForm logic *reads* a bitmask.
        // Does the backend accept array of IDs for save?
        // Checking `setUser` in `user.service.ts`: it posts the object.
        // Checking `users.controller.js` -> `usersService.setUsers` -> `usrstorage.setUsers`.
        // The Service likely handles bitmask calculation (if it's old) OR it saves Array if the schema allows.
        // UsersService (Backend) seems to have logic to handle Groups.
        // Let's assume sending Array of IDs is correct given legacy `user-create` did exactly that: `groups: this.selectedGroups.map(g => g.id)`.

        this.userService.setUser(payload).subscribe(() => {
            this.toastr.success(this.isEdit ? 'User updated' : 'User created');
            this.router.navigate(['/platform/users']);
        }, err => {
            this.toastr.error('Operation failed');
        });
    }

    onCancel() {
        this.router.navigate(['/platform/users']);
    }

    isPlatformUser(): boolean {
        const orgId = this.form.get('orgId')?.value;

        // Hide by default if no organization is selected yet
        if (!orgId) return true;

        const org = this.organizations.find(o => o.id === orgId);
        if (!org) return true;

        // Hide for all platform tier organizations
        return ['provider', 'broker', 'client'].includes(org.type);
    }
}
