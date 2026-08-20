import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PlatformLayoutComponent } from './platform-layout.component';
import { PlatformDashboardComponent } from './dashboard/platform-dashboard.component';
import { OrganizationListComponent } from './orgs/org-list.component';
import { PlanListComponent } from './plans/plan-list.component';
import { SubscriptionListComponent } from './subscriptions/subscription-list.component';
import { UserListComponent } from './users/user-list.component';
import { UserDetailComponent } from './users/user-detail/user-detail.component';
import { AuthGuard } from '../_helpers/auth.guard';
import { ProjectListComponent } from './projects/project-list.component';
import { AccessMonitoringComponent } from './access-monitoring/access-monitoring.component';

const routes: Routes = [
    {
        path: 'platform',
        component: PlatformLayoutComponent,
        canActivate: [AuthGuard],
        children: [
            { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
            { path: 'dashboard', component: PlatformDashboardComponent },
            { path: 'orgs', component: OrganizationListComponent },
            { path: 'plans', component: PlanListComponent },
            { path: 'subscriptions', component: SubscriptionListComponent },
            { path: 'users', component: UserListComponent },
            { path: 'users/create', component: UserDetailComponent },
            { path: 'users/:username', component: UserDetailComponent },
            { path: 'projects', component: ProjectListComponent },
            { path: 'access-monitoring', component: AccessMonitoringComponent }
        ]
    }
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule]
})
export class PlatformRoutingModule { }
