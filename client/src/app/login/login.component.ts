import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../_services/auth.service';
import { ToastrService } from 'ngx-toastr';

@Component({
  selector: 'app-login',
  template: `
    <div class="super-login-container">
      
      <!-- Left Panel: 70% Features & Animations -->
      <div class="features-panel">
        <div class="features-background"></div>
        <div class="features-content">
          
          <div class="brand">
            <div class="brand-logo"></div>
            <h1>XCADA</h1>
            <p>The Ultimate Platform Engine</p>
          </div>

          <div class="carousel-container">
            <div class="carousel-slide" *ngFor="let slide of slides; let i = index" [class.active]="currentSlide === i">
              <div class="slide-image-wrapper">
                <img [src]="slide.image" alt="UI Preview" class="slide-image">
              </div>
              <div class="slide-text">
                <h2>{{ slide.title }}</h2>
                <p>{{ slide.description }}</p>
              </div>
            </div>
          </div>

          <div class="carousel-indicators">
            <div class="indicator" *ngFor="let slide of slides; let i = index" [class.active]="currentSlide === i" (click)="setSlide(i)"></div>
          </div>
        </div>
      </div>

      <!-- Right Panel: 30% Login Form -->
      <div class="login-panel">
        <div class="login-wrapper">
          <div class="login-header">
            <h2>Command Your Domain</h2>
            <p>Authenticate to access the Platform Engine</p>
          </div>

          <mat-card class="glass-login-card">
            <mat-card-content>
              <form [formGroup]="loginForm" (ngSubmit)="onSubmit()">
                
                <div class="form-group">
                  <mat-form-field appearance="fill" class="full-width custom-input">
                    <mat-label>Username</mat-label>
                    <input matInput formControlName="username" required>
                    <mat-icon matSuffix>person_outline</mat-icon>
                  </mat-form-field>
                </div>

                <div class="form-group">
                  <mat-form-field appearance="fill" class="full-width custom-input">
                    <mat-label>Password</mat-label>
                    <input matInput [type]="hidePassword ? 'password' : 'text'" formControlName="password" required>
                    <button mat-icon-button matSuffix (click)="hidePassword = !hidePassword" type="button">
                      <mat-icon>{{hidePassword ? 'visibility_off' : 'visibility'}}</mat-icon>
                    </button>
                  </mat-form-field>
                </div>

                <div class="actions">
                  <button mat-raised-button type="submit" [disabled]="loginForm.invalid || isLoading" class="glow-btn full-width">
                    <mat-spinner diameter="20" *ngIf="isLoading" class="btn-spinner"></mat-spinner>
                    <span *ngIf="!isLoading">Sign In</span>
                    <span *ngIf="isLoading">Authenticating...</span>
                  </button>
                </div>
              </form>
            </mat-card-content>
          </mat-card>

          <div class="footer">
            <p>&copy; 2026 XCADA Systems. All rights reserved.</p>
            <div class="footer-links">
              <a href="#">Privacy</a> &bull; <a href="#">Terms</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      font-family: 'Inter', 'Roboto', sans-serif;
    }

    .super-login-container {
      display: flex;
      width: 100%;
      height: 100%;
      background-color: var(--fuxa-bg);
    }

    /* --- Left Panel: Hero Section --- */
    .features-panel {
      flex: 6;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 6rem;
      color: #ffffff;
      overflow: hidden;
      background: radial-gradient(circle at 0% 0%, #2c3e50 0%, #1a252f 100%);
    }

    .features-panel::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      background: url('data:image/svg+xml;utf8,<svg width="40" height="40" xmlns="http://www.w3.org/2000/svg"><circle cx="2" cy="2" r="1" fill="rgba(255,255,255,0.05)"/></svg>');
      z-index: 0;
    }

    .features-background {
      position: absolute;
      top: -50%; left: -50%; right: -50%; bottom: -50%;
      background: 
        radial-gradient(circle at 30% 30%, rgba(236, 114, 17, 0.15) 0%, transparent 50%),
        radial-gradient(circle at 70% 70%, rgba(0, 115, 187, 0.15) 0%, transparent 50%);
      animation: pulseBg 15s ease-in-out infinite alternate;
      z-index: 1;
    }

    @keyframes pulseBg {
      0% { transform: scale(1); opacity: 0.8; }
      100% { transform: scale(1.1); opacity: 1; }
    }

    .features-content {
      position: relative;
      z-index: 2;
      max-width: 800px;
      margin: 0 auto;
      width: 100%;
    }

    .brand {
      margin-bottom: 3rem;
      animation: slideIn 1s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .brand h1 {
      font-size: 4rem;
      font-weight: 800;
      margin: 0;
      letter-spacing: -1.5px;
      background: linear-gradient(135deg, #ffffff 0%, #b0bec5 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      text-shadow: 0 10px 30px rgba(0,0,0,0.3);
    }

    .brand p {
      font-size: 1.25rem;
      color: rgba(255, 255, 255, 0.7);
      font-weight: 400;
      letter-spacing: 1px;
      text-transform: uppercase;
      margin-top: 0.5rem;
    }

    /* Premium Carousel */
    .carousel-container {
      position: relative;
      height: 480px;
      perspective: 1000px;
    }

    .carousel-slide {
      position: absolute;
      top: 0; left: 0;
      width: 100%;
      opacity: 0;
      transform: rotateY(10deg) translateX(30px) scale(0.95);
      transition: all 0.8s cubic-bezier(0.16, 1, 0.3, 1);
      visibility: hidden;
    }

    .carousel-slide.active {
      opacity: 1;
      transform: rotateY(0deg) translateX(0) scale(1);
      visibility: visible;
    }

    .slide-image-wrapper {
      width: 100%;
      height: 340px;
      border-radius: 16px;
      overflow: hidden;
      margin-bottom: 2rem;
      box-shadow: 0 25px 50px -12px rgba(0,0,0,0.6);
      border: 1px solid rgba(255,255,255,0.1);
      position: relative;
    }

    .slide-image-wrapper::after {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      background: linear-gradient(to top, rgba(26, 37, 47, 0.9) 0%, transparent 50%);
      pointer-events: none;
    }

    .slide-image {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 10s ease-out;
    }

    .carousel-slide.active .slide-image {
      transform: scale(1.08);
    }

    .slide-text h2 {
      font-size: 2rem;
      font-weight: 700;
      margin: 0 0 0.5rem 0;
      color: #ffffff;
      text-shadow: 0 2px 4px rgba(0,0,0,0.5);
    }

    .slide-text p {
      font-size: 1.1rem;
      line-height: 1.6;
      color: rgba(255, 255, 255, 0.8);
      margin: 0;
    }

    /* Indicators */
    .carousel-indicators {
      display: flex;
      gap: 12px;
      margin-top: 2rem;
    }

    .indicator {
      width: 12px;
      height: 12px;
      background: rgba(255, 255, 255, 0.2);
      border-radius: 50%;
      cursor: pointer;
      transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .indicator.active {
      background: var(--fuxa-primary);
      width: 32px;
      border-radius: 6px;
      box-shadow: 0 0 15px rgba(236, 114, 17, 0.6);
    }

    /* --- Right Panel (Login Form) --- */
    .login-panel {
      flex: 4;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      padding: 3rem;
      position: relative;
      box-shadow: -20px 0 40px rgba(0, 0, 0, 0.1);
      z-index: 10;
    }

    .login-wrapper {
      width: 100%;
      max-width: 420px;
      animation: slideInUp 0.8s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .login-header {
      margin-bottom: 2.5rem;
      text-align: center;
    }

    .login-header h2 {
      color: var(--fuxa-text);
      font-size: 2.2rem;
      font-weight: 800;
      margin: 0 0 0.5rem 0;
      letter-spacing: -0.5px;
    }

    .login-header p {
      color: var(--fuxa-text-secondary);
      margin: 0;
      font-size: 1.05rem;
    }

    .glass-login-card {
      background: #ffffff !important;
      border: 1px solid rgba(0,0,0,0.05) !important;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.08) !important;
      border-radius: 16px !important;
      padding: 2.5rem 2rem !important;
    }

    .form-group {
      margin-bottom: 1.5rem;
    }

    .full-width {
      width: 100%;
    }

    /* Material Overrides */
    ::ng-deep .custom-input .mat-form-field-flex {
      background-color: #f8fafc !important;
      border-radius: 8px !important;
      border: 1px solid #e2e8f0;
      transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      padding: 0 16px !important;
    }

    ::ng-deep .custom-input.mat-focused .mat-form-field-flex {
      border-color: var(--fuxa-primary) !important;
      background-color: #ffffff !important;
      box-shadow: 0 0 0 4px rgba(236, 114, 17, 0.1);
    }

    ::ng-deep .custom-input .mat-form-field-underline {
      display: none;
    }

    ::ng-deep .custom-input .mat-form-field-label {
      color: #94a3b8 !important;
      font-weight: 500;
    }

    ::ng-deep .custom-input input.mat-input-element {
      color: var(--fuxa-text) !important;
      font-weight: 600;
      font-size: 1rem;
    }

    ::ng-deep .custom-input mat-icon {
      color: #94a3b8;
      transition: color 0.3s ease;
    }

    ::ng-deep .custom-input.mat-focused mat-icon {
      color: var(--fuxa-primary);
    }

    .glow-btn {
      background: var(--fuxa-primary) !important;
      color: white !important;
      height: 52px;
      border-radius: 8px !important;
      font-size: 1.1rem !important;
      font-weight: 700 !important;
      letter-spacing: 0.5px;
      margin-top: 1rem;
      transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1) !important;
      box-shadow: 0 10px 20px rgba(236, 114, 17, 0.3) !important;
      border: none !important;
    }

    .glow-btn:hover:not([disabled]) {
      transform: translateY(-2px);
      box-shadow: 0 15px 25px rgba(236, 114, 17, 0.4) !important;
      background: var(--fuxa-primary-hover) !important;
    }

    .glow-btn:active:not([disabled]) {
      transform: translateY(0);
      box-shadow: 0 5px 10px rgba(236, 114, 17, 0.3) !important;
    }

    .glow-btn[disabled] {
      background: #e2e8f0 !important;
      color: #94a3b8 !important;
      box-shadow: none !important;
    }

    .btn-spinner {
      display: inline-block;
      margin-right: 10px;
      vertical-align: middle;
    }
    ::ng-deep .btn-spinner circle {
      stroke: #ffffff !important;
    }

    .footer {
      margin-top: 3rem;
      text-align: center;
      color: #94a3b8;
      font-size: 0.9rem;
    }

    .footer p {
      margin: 0 0 0.5rem 0;
    }

    .footer-links a {
      color: var(--fuxa-text-secondary);
      text-decoration: none;
      font-weight: 600;
      transition: color 0.2s;
    }

    .footer-links a:hover {
      color: var(--fuxa-primary);
    }

    /* Animations */
    @keyframes slideIn {
      from { opacity: 0; transform: translateX(-30px); }
      to { opacity: 1; transform: translateX(0); }
    }

    @keyframes slideInUp {
      from { opacity: 0; transform: translateY(30px); }
      to { opacity: 1; transform: translateY(0); }
    }

    /* Responsive */
    @media (max-width: 1024px) {
      .super-login-container {
        flex-direction: column;
      }
      .features-panel {
        display: none;
      }
      .login-panel {
        flex: 1;
        width: 100%;
        padding: 2rem 1.5rem;
        box-shadow: none;
        justify-content: center;
      }
      .login-wrapper {
        max-width: 100%;
      }
    }
  `]
})
export class LoginComponent implements OnInit, OnDestroy {
  loginForm: FormGroup;
  isLoading = false;
  hidePassword = true;
  returnUrl: string;

  // Carousel Data
  currentSlide = 0;
  slideInterval: any;
  slides = [
    {
      image: 'assets/images/scada_dashboard.png',
      title: 'Industrial SCADA Automation',
      description: 'Futuristic telemetry dashboards, high-fidelity real-time factory schematics, and deep observability across your entire operational fleet.'
    },
    {
      image: 'assets/images/process_control.png',
      title: 'Process Building & Control',
      description: 'Sophisticated process control software, complex pipe & tank visualization, and dynamic analytics engineered for enterprise-scale industrial monitoring.'
    },
    {
      image: 'assets/images/predictive_maintenance.png',
      title: 'Predictive Analytics & Lifing',
      description: 'Advanced data visualizations for predictive maintenance, intelligent equipment lifing charts, and automated fault detection to optimize operational lifespans.'
    }
  ];

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService,
    private toastr: ToastrService
  ) {
    const currentUser = this.authService.currentUserValue;
    if (currentUser) {
      this.authService.signOut();
    }
  }

  ngOnInit() {
    this.loginForm = this.fb.group({
      username: ['', Validators.required],
      password: ['', Validators.required]
    });
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/platform/dashboard';

    // Start Carousel
    this.startCarousel();
  }

  ngOnDestroy() {
    if (this.slideInterval) {
      clearInterval(this.slideInterval);
    }
  }

  startCarousel() {
    this.slideInterval = setInterval(() => {
      this.currentSlide = (this.currentSlide + 1) % this.slides.length;
    }, 5000); // 5 seconds per slide
  }

  setSlide(index: number) {
    this.currentSlide = index;
    // Reset interval on manual interaction
    clearInterval(this.slideInterval);
    this.startCarousel();
  }

  onSubmit() {
    if (this.loginForm.invalid) return;
    this.isLoading = true;
    this.authService.signin(this.loginForm.value.username, this.loginForm.value.password).subscribe(
      user => {
        if (user) {
          if (this.returnUrl && this.returnUrl !== '/platform/dashboard') {
            this.router.navigate([this.returnUrl]);
          } else {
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

