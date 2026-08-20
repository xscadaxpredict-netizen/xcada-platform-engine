import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PlatformRoutingModule } from './platform-routing.module';
import { TranslateModule } from '@ngx-translate/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTableModule } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSortModule } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDialogModule } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../gui-helpers/confirm-dialog/confirm-dialog.component';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatMenuModule } from '@angular/material/menu';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { MatChipsModule } from '@angular/material/chips';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';

import { UsageMonitorComponent } from './usage-monitor/usage-monitor.component';
import { OrganizationListComponent } from './orgs/org-list.component';
import { PlanListComponent } from './plans/plan-list.component';
import { PlanCreateComponent } from './plans/plan-create/plan-create.component';
import { SubscriptionListComponent } from './subscriptions/subscription-list.component';
import { PlatformDashboardComponent } from './dashboard/platform-dashboard.component';
import { PlatformLayoutComponent } from './platform-layout.component';
import { SubscriptionAssignDialogComponent } from './subscriptions/subscription-assign-dialog.component';
import { OrgCreateDialogComponent } from './orgs/org-create-dialog.component';
import { UserListComponent } from './users/user-list.component';
import { UserDetailComponent } from './users/user-detail/user-detail.component';
import { OrgDetailDialogComponent } from './orgs/org-detail-dialog.component';

import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatExpansionModule } from '@angular/material/expansion';

import { ProjectListComponent } from './projects/project-list.component';
import { ProjectDialogComponent } from './projects/project-dialog.component';
import { ProjectDetailComponent } from './projects/project-detail/project-detail.component';
import { ProjectWorkspaceComponent } from './projects/project-workspace/project-workspace.component';
import { AccessMonitoringComponent } from './access-monitoring/access-monitoring.component';

@NgModule({
    declarations: [
        PlatformLayoutComponent,
        PlatformDashboardComponent,
        OrganizationListComponent,
        OrgCreateDialogComponent,
        UserListComponent,
        UserDetailComponent,
        PlanListComponent,
        SubscriptionListComponent,
        UsageMonitorComponent,
        PlanCreateComponent,
        SubscriptionAssignDialogComponent,
        OrgDetailDialogComponent,
        ConfirmDialogComponent,
        ProjectListComponent,
        ProjectDialogComponent,
        ProjectDetailComponent,
        ProjectWorkspaceComponent,
        AccessMonitoringComponent
    ],
    imports: [
        CommonModule,
        RouterModule,
        PlatformRoutingModule,
        TranslateModule,
        FormsModule,
        ReactiveFormsModule,
        MatTableModule,
        MatIconModule,
        MatButtonModule,
        MatDialogModule,
        MatSelectModule,
        MatInputModule,
        MatFormFieldModule,
        MatPaginatorModule,
        MatSortModule,
        MatTooltipModule,
        MatMenuModule,
        MatCardModule,
        MatTabsModule,
        MatProgressBarModule,
        MatProgressSpinnerModule,
        MatChipsModule,
        MatListModule,
        MatSidenavModule,
        MatToolbarModule,
        MatExpansionModule,
        MatDatepickerModule,
        MatNativeDateModule,
        MatCheckboxModule,
        MatButtonToggleModule
    ],
    exports: [
        UsageMonitorComponent,
        OrganizationListComponent,
        PlanListComponent,
        SubscriptionListComponent,
        PlatformDashboardComponent,
        PlatformLayoutComponent,
        OrgCreateDialogComponent,
        UserDetailComponent,
        ConfirmDialogComponent,
        AccessMonitoringComponent
    ]
})
export class PlatformModule { }
