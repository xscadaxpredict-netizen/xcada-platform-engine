
import { Component, OnInit, ViewChild } from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { MatSort } from '@angular/material/sort';
import { Router } from '@angular/router'; // Added Router
import { UserService } from '../../_services/user.service';
import { PlatformService } from '../../_services/platform.service';

import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../gui-helpers/confirm-dialog/confirm-dialog.component';

@Component({
    selector: 'app-user-list',
    templateUrl: './user-list.component.html',
    styleUrls: ['./user-list.component.css']
})
export class UserListComponent implements OnInit {
    displayedColumns: string[] = ['username', 'fullname', 'organization', 'type', 'groups', 'actions'];
    dataSource = new MatTableDataSource<any>([]);
    isLoading = true;

    @ViewChild(MatSort, { static: true }) sort: MatSort;

    constructor(
        private userService: UserService,
        private platformService: PlatformService,
        private router: Router, // Injected Router
        private toastr: ToastrService,
        private translate: TranslateService,
        private dialog: MatDialog
    ) { }

    ngOnInit() {
        this.loadUsers();
    }

    loadUsers() {
        this.isLoading = true;
        // getUsers accepts query params. We want all allowed users.
        this.userService.getUsers({}).subscribe(
            (users) => {
                this.dataSource.data = users || [];
                this.dataSource.sort = this.sort;
                this.isLoading = false;
                // Optionally fetch Orgs to map IDs to Names if 'orgId' is all we have.
                // Assuming backend might populate orgName? Unlikely based on UsersService.
                // I should fetch organizations to resolve names.
                this.resolveOrgNames();
                this.resolveGroupNames();
            },
            (error) => {
                console.error('Error loading users', error);
                this.isLoading = false;
            }
        );
    }

    orgMap: { [id: string]: string } = {};
    orgTypeMap: { [id: string]: string } = {};
    groupMap: { [id: number]: string } = {};

    resolveOrgNames() {
        // Optimistic approach: load all visible orgs
        this.platformService.getOrganizations().subscribe(orgs => {
            orgs.forEach(o => {
                this.orgMap[o.id] = o.name;
                this.orgTypeMap[o.id] = o.type;
            });
        });
    }

    resolveGroupNames() {
        this.userService.getGroups().subscribe(groups => {
            groups.forEach(g => this.groupMap[g.id] = g.name);
        });
    }

    onAddUser() {
        this.router.navigate(['/platform/users/create']);
    }

    onEditUser(user: any) {
        this.router.navigate(['/platform/users', user.username]);
    }

    onDeleteUser(user: any) {
        const dialogRef = this.dialog.open(ConfirmDialogComponent, {
            data: {
                msg: this.translate.instant('msg.user-remove', { value: user.username })
            },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                this.userService.removeUser(user).subscribe(() => {
                    this.toastr.success('User deleted');
                    this.loadUsers();
                }, err => {
                    const msg = err.error?.message || 'Error deleting user';
                    this.toastr.error(msg);
                });
            }
        });
    }

    getOrgName(orgId: string): string {
        return this.orgMap[orgId] || orgId || '-';
    }

    getOrgType(orgId: string): string {
        return this.orgTypeMap[orgId] || '-';
    }

    getGroupNames(groups: any): string {
        if (!groups) return '-';
        if (Array.isArray(groups)) {
            return groups.map(gId => this.groupMap[gId] || gId).join(', ');
        }
        return this.groupMap[groups] || groups;
    }
}
