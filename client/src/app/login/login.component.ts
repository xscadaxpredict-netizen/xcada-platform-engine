import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../_services/auth.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-login',
  template: `
    <div class="login-container">
      <div class="login-content">
        <div class="brand-header">
            <h1 class="brand-title">XCADA</h1>
            <p class="brand-subtitle">Platform Engine</p>
        </div>
        
        <mat-card class="login-card">
          <mat-card-header>
            <mat-card-title>Sign in</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <form [formGroup]="loginForm" (ngSubmit)="onSubmit()">
              <div class="form-row">
                <mat-form-field appearance="outline" class="full-width">
                    <mat-label>Username</mat-label>
                    <input matInput formControlName="username" required>
                    <mat-icon matSuffix>person</mat-icon>
                </mat-form-field>
              </div>

              <div class="form-row">
                <mat-form-field appearance="outline" class="full-width">
                    <mat-label>Password</mat-label>
                    <input matInput [type]="hidePassword ? 'password' : 'text'" formControlName="password" required>
                    <button mat-icon-button matSuffix (click)="hidePassword = !hidePassword" [attr.aria-label]="'Hide password'" [attr.aria-pressed]="hidePassword" type="button">
                      <mat-icon>{{hidePassword ? 'visibility_off' : 'visibility'}}</mat-icon>
                    </button>
                </mat-form-field>
              </div>

              <div class="actions">
                  <button mat-raised-button color="primary" type="submit" [disabled]="loginForm.invalid || isLoading" class="full-width login-btn">
                    <mat-spinner diameter="20" *ngIf="isLoading" style="display:inline-block; margin-right: 10px;"></mat-spinner>
                    Sign In
                  </button>
              </div>
            </form>
          </mat-card-content>
        </mat-card>
        
        <div class="footer">
            <p>&copy; 2026 XCADA Systems. All rights reserved.</p>
            <div class="footer-links">
              <a href="#">Privacy Policy</a>
              <span class="separator">|</span>
              <a href="#">Terms of Service</a>
            </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-container { 
        display: flex; 
        justify-content: center; 
        align-items: center; 
        height: 100vh; 
        width: 100vw;
        background-color: var(--fuxa-header-bg);
        background-image: radial-gradient(rgba(255,255,255,0.1) 1px, transparent 1px);
        background-size: 20px 20px;
    }
    .login-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        z-index: 2;
        animation: fadeIn 0.5s ease-out;
    }
    @keyframes fadeIn {
        from { opacity: 0; transform: translateY(-20px); }
        to { opacity: 1; transform: translateY(0); }
    }
    .brand-header {
        text-align: center;
        margin-bottom: 32px;
    }
    .brand-title {
        font-size: 2.5rem;
        font-weight: 800;
        margin: 0;
        letter-spacing: -0.02em;
        color: #ffffff;
        text-shadow: 0 2px 4px rgba(0,0,0,0.3);
    }
    .brand-subtitle {
        color: #b6b9bd;
        font-size: 1.1rem;
        margin-top: 4px;
        font-weight: 500;
    }
    .login-card { 
        width: 360px; 
        padding: 32px; 
        background: var(--fuxa-panel) !important;
        border: 1px solid var(--fuxa-border);
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2) !important;
        border-radius: 8px !important;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .login-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -2px rgba(0, 0, 0, 0.2) !important;
    }
    .mat-card-title {
        text-align: left;
        font-size: 1.5rem !important;
        margin-bottom: 24px !important;
        color: var(--fuxa-text) !important;
        font-weight: 600 !important;
    }
    .form-row {
        margin-bottom: 8px;
    }
    .full-width { width: 100%; }
    
    /* Input Styling fixes */
    ::ng-deep .mat-form-field-wrapper {
        padding-bottom: 0;
    }
    
    .login-btn {
        margin-top: 16px;
        height: 44px;
        font-size: 1rem;
        text-transform: none;
        letter-spacing: 0.5px;
        font-weight: 600;
        box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06) !important;
        transition: all 0.2s;
    }
    .login-btn:hover:not([disabled]) {
        background-color: #2c507c !important;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06) !important;
    }

    .footer {
        margin-top: 32px;
        color: #b6b9bd;
        font-size: 0.8rem;
        text-align: center;
    }
    .footer p { margin: 0 0 8px 0; }
    .footer-links {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 8px;
    }
    .footer a {
        color: #ffffff;
        text-decoration: none;
        transition: color 0.2s;
        opacity: 0.8;
    }
    .footer a:hover {
        color: var(--fuxa-primary);
        text-decoration: underline;
        opacity: 1;
    }
    .separator { color: #545b64; }
  `]
})
export class LoginComponent implements OnInit {
  loginForm: FormGroup;
  isLoading = false;
  hidePassword = true;
  returnUrl: string;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private toastr: ToastrService
  ) {
    const currentUser = this.authService.currentUserValue;
    if (currentUser) {
      if (currentUser.userType === 'project') {
        this.router.navigate(['/platform/projects']);
      } else if (currentUser.orgType === 'client') {
        this.router.navigate(['/platform/orgs']);
      } else {
        this.router.navigate(['/platform/dashboard']);
      }
    }
  }

  ngOnInit() {
    this.loginForm = this.fb.group({
      username: ['', Validators.required],
      password: ['', Validators.required]
    });
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/platform/dashboard';
  }

  onSubmit() {
    if (this.loginForm.invalid) return;
    this.isLoading = true;
    this.authService.signin(this.loginForm.value.username, this.loginForm.value.password).subscribe(
      user => {
        if (user) {
          // If returnUrl is set (and not default), use it
          if (this.returnUrl && this.returnUrl !== '/platform/dashboard') {
            this.router.navigate([this.returnUrl]);
          } else {
            // Default Redirect Logic
            if (user.userType === 'project') {
              this.router.navigate(['/platform/projects']);
            } else if (user.orgType === 'client') {
              this.router.navigate(['/platform/orgs']);
            } else {
              this.router.navigate(['/platform/dashboard']);
            }
          }
        } else {
          this.toastr.error('Invalid credentials');
          this.isLoading = false;
        }
      },
      error => {
        this.toastr.error('Login failed: ' + (error.error?.message || error.message));
        this.isLoading = false;
      }
    );
  }
}
