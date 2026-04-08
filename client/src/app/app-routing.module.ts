import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PlatformDashboardComponent } from './platform/dashboard/platform-dashboard.component';
import { LoginComponent } from './login/login.component';
import { AuthGuard } from './_helpers/auth.guard';

const routes: Routes = [
    { path: '', redirectTo: '/login', pathMatch: 'full' },
    { path: 'login', component: LoginComponent },
    // Platform routes are handled by PlatformRoutingModule imported in PlatformModule
];

@NgModule({
    imports: [RouterModule.forRoot(routes)],
    exports: [RouterModule]
})
export class AppRoutingModule { }
