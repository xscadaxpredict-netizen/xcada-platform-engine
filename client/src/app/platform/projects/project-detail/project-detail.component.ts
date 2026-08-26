import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialog } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ProjectService } from '../../../_services/project.service';
import { UserService } from '../../../_services/user.service';
import { MatTableDataSource } from '@angular/material/table';
import { ToastrService } from 'ngx-toastr';
import { ConfirmDialogComponent } from '../../../gui-helpers/confirm-dialog/confirm-dialog.component';

@Component({
    selector: 'app-project-detail',
    templateUrl: './project-detail.component.html',
    styleUrls: ['./project-detail.component.css']
})
export class ProjectDetailComponent implements OnInit {
    project: any;
    isLoading = false;
    isAddingUser = false;

    usersDataSource = new MatTableDataSource<any>([]);
    userColumns = ['name', 'email', 'role', 'actions'];

    userSelectionMode: 'create' | 'existing' = 'create';
    existingProjectUsers: any[] = [];
    selectedExistingUserId: number | null = null;
    selectedExistingGroupId: string = '';

    addUserForm: FormGroup;
    availableGroups: any[] = [];

    constructor(
        public dialogRef: MatDialogRef<ProjectDetailComponent>,
        @Inject(MAT_DIALOG_DATA) public data: any,
        private projectService: ProjectService,
        private userService: UserService,
        private fb: FormBuilder,
        private toastr: ToastrService,
        private dialog: MatDialog
    ) {
        this.project = data.project;
        this.addUserForm = this.fb.group({
            username: ['', Validators.required],
            email: ['', [Validators.email]],
            fullName: [''],
            password: ['', [Validators.required, Validators.minLength(6)]],
            groupId: ['', Validators.required]
        });
    }

    ngOnInit(): void {
        this.loadUsers();
        this.loadGroups();
        this.loadExistingProjectUsers();
    }

    loadExistingProjectUsers() {
        this.userService.getUsers({ userType: 'project' }).subscribe({
            next: (users) => {
                if (users) {
                    this.existingProjectUsers = users;
                }
            },
            error: (err) => {
                console.error('Failed to load existing project users', err);
            }
        });
    }

    getAvailableExistingUsers() {
        if (!this.existingProjectUsers) return [];
        // Filter out users that are already mapped to this project
        const assignedUserIds = this.usersDataSource.data.map(u => u.user.id);
        return this.existingProjectUsers.filter(u => !assignedUserIds.includes(u.id));
    }

    loadUsers() {
        this.isLoading = true;
        this.projectService.getProjectUsers(this.project.id).subscribe({
            next: (users) => {
                this.usersDataSource.data = users;
                this.isLoading = false;
            },
            error: (err) => {
                this.toastr.error('Failed to load project users');
                this.isLoading = false;
            }
        });
    }

    loadGroups() {
        this.userService.getGroups().subscribe({
            next: (groups) => {
                this.availableGroups = groups;
            }
        });
    }

    customPermissions: { [key: string]: boolean } = {
        'xcada:design': true,
        'xcada:controls': false,
        'xcada:performance': false,
        'xcada:lifing': false,
        'xcada:prognostics': false
    };

    get isEngineerRoleSelected() {
        if (this.userSelectionMode === 'create') {
            return this.getSelectedGroup(this.addUserForm.get('groupId')?.value)?.name?.toLowerCase().includes('engineer');
        } else {
            return this.getSelectedGroup(this.selectedExistingGroupId)?.name?.toLowerCase().includes('engineer');
        }
    }

    getCustomPermissionsArray() {
        const perms = [];
        for (const [key, val] of Object.entries(this.customPermissions)) {
            if (val) perms.push(key);
        }
        if (!perms.includes('xcada:operate')) perms.push('xcada:operate');
        if (!perms.includes('xcada:view')) perms.push('xcada:view');
        return perms;
    }

    onAddUser() {
        if (this.userSelectionMode === 'create') {
            if (this.addUserForm.invalid) return;

            this.isAddingUser = true;
            const formValue = this.addUserForm.value;

            this.projectService.addProjectUser(this.project.id, {
                username: formValue.username,
                email: formValue.email || undefined,
                fullName: formValue.fullName,
                password: formValue.password,
                groupId: formValue.groupId,
                permissions: this.isEngineerRoleSelected ? this.getCustomPermissionsArray() : undefined
            }).subscribe({
                next: () => {
                    this.toastr.success('User created and added successfully');
                    this.isAddingUser = false;
                    this.addUserForm.reset();
                    this.loadUsers();
                },
                error: (err) => {
                    this.toastr.error('Failed to add user: ' + (err.error?.message || err.message));
                    this.isAddingUser = false;
                }
            });
        } else if (this.userSelectionMode === 'existing') {
            if (!this.selectedExistingUserId) {
                this.toastr.warning('Please select an existing user');
                return;
            }

            this.isAddingUser = true;
            this.projectService.addProjectUser(this.project.id, {
                userId: this.selectedExistingUserId,
                groupId: this.selectedExistingGroupId || undefined,
                permissions: this.isEngineerRoleSelected ? this.getCustomPermissionsArray() : undefined
            }).subscribe({
                next: () => {
                    this.toastr.success('Existing user successfully assigned to project');
                    this.isAddingUser = false;
                    this.selectedExistingUserId = null;
                    this.selectedExistingGroupId = '';
                    this.loadUsers();
                },
                error: (err) => {
                    this.toastr.error('Failed to assign user: ' + (err.error?.message || err.message));
                    this.isAddingUser = false;
                }
            });
        }
    }

    onRemoveUser(userMapping: any) {
        const msg = `Are you sure you want to remove ${userMapping.user?.email || userMapping.user?.username} from this project?`;
        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: { msg: msg },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.projectService.removeProjectUser(this.project.id, userMapping.userId).subscribe({
                    next: () => {
                        this.toastr.success('User removed from project');
                        this.loadUsers();
                    },
                    error: (err) => {
                        this.toastr.error('Failed to remove user: ' + (err.error?.message || err.message));
                    }
                });
            }
        });
    }

    getSelectedGroup(groupId: any): any {
        if (!groupId) return null;
        const id = typeof groupId === 'string' ? parseInt(groupId, 10) : groupId;
        return this.availableGroups.find(g => g.id === id);
    }

    onClose(): void {
        this.dialogRef.close();
    }
}
