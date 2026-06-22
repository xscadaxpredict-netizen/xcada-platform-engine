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
      background-color: #050a14;
    }

    /* --- Left Panel (70%) --- */
    .features-panel {
      flex: 7;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 5rem;
      color: white;
      overflow: hidden;
      background: linear-gradient(135deg, #0b1120 0%, #050a14 100%);
    }

    /* Animated Abstract Background */
    .features-background {
      position: absolute;
      top: -50%; left: -50%; right: -50%; bottom: -50%;
      background: 
        radial-gradient(circle at 50% 50%, rgba(26, 115, 232, 0.15) 0%, transparent 40%),
        radial-gradient(circle at 80% 20%, rgba(108, 28, 204, 0.1) 0%, transparent 30%);
      animation: rotateBg 30s linear infinite;
      z-index: 1;
    }

    @keyframes rotateBg {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }

    .features-content {
      position: relative;
      z-index: 2;
      max-width: 900px;
      margin: 0 auto;
      width: 100%;
    }

    .brand {
      margin-bottom: 2rem;
      animation: fadeDown 1s ease-out;
    }

    .brand h1 {
      font-size: 3.5rem;
      font-weight: 800;
      margin: 0;
      letter-spacing: -1px;
      color: #ffffff;
      text-shadow: 0 4px 15px rgba(255, 255, 255, 0.2);
    }

    .accent {
      color: #3b82f6;
      background: -webkit-linear-gradient(45deg, #3b82f6, #8b5cf6);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    .brand p {
      font-size: 1.25rem;
      color: #94a3b8;
      font-weight: 500;
      margin-top: 0.5rem;
    }

    /* Carousel */
    .carousel-container {
      position: relative;
      height: 480px;
    }

    .carousel-slide {
      position: absolute;
      top: 0; left: 0;
      width: 100%;
      opacity: 0;
      transform: translateX(30px);
      transition: all 0.8s cubic-bezier(0.4, 0, 0.2, 1);
      visibility: hidden;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }

    .carousel-slide.active {
      opacity: 1;
      transform: translateX(0);
      visibility: visible;
    }

    .slide-image-wrapper {
      width: 100%;
      height: 320px;
      border-radius: 12px;
      overflow: hidden;
      margin-bottom: 2rem;
      box-shadow: 0 20px 40px rgba(0,0,0,0.4);
      border: 1px solid rgba(255,255,255,0.05);
      position: relative;
    }

    .slide-image-wrapper::after {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      background: linear-gradient(to top, rgba(5,10,20,0.8) 0%, transparent 40%);
      pointer-events: none;
    }

    .slide-image {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 10s linear;
    }

    .carousel-slide.active .slide-image {
      transform: scale(1.05);
    }

    .slide-text h2 {
      font-size: 2.2rem;
      font-weight: 700;
      margin: 0 0 0.5rem 0;
      color: #f8fafc;
    }

    .slide-text p {
      font-size: 1.15rem;
      line-height: 1.6;
      color: #94a3b8;
      max-width: 700px;
      margin: 0;
    }

    /* Indicators */
    .carousel-indicators {
      display: flex;
      gap: 12px;
      margin-top: 2rem;
    }

    .indicator {
      width: 40px;
      height: 4px;
      background: rgba(255, 255, 255, 0.2);
      border-radius: 2px;
      cursor: pointer;
      transition: all 0.3s ease;
    }

    .indicator.active {
      background: #3b82f6;
      width: 64px;
      box-shadow: 0 0 10px rgba(59, 130, 246, 0.5);
    }

    /* --- Right Panel (30%) --- */
    .login-panel {
      flex: 3;
      min-width: 400px;
      background: #0f172a;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      padding: 3rem;
      position: relative;
      border-left: 1px solid rgba(255, 255, 255, 0.05);
      box-shadow: -10px 0 30px rgba(0, 0, 0, 0.5);
    }

    .login-wrapper {
      width: 100%;
      max-width: 380px;
      animation: fadeUp 1s ease-out;
    }

    .login-header {
      margin-bottom: 2.5rem;
      text-align: left;
    }

    .login-header h2 {
      color: #f8fafc;
      font-size: 2rem;
      font-weight: 700;
      margin: 0 0 0.5rem 0;
    }

    .login-header p {
      color: #64748b;
      margin: 0;
      font-size: 1rem;
    }

    .glass-login-card {
      background: rgba(30, 41, 59, 0.7) !important;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.1);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5) !important;
      border-radius: 16px !important;
      padding: 2rem 1.5rem !important;
    }

    .form-group {
      margin-bottom: 1.25rem;
    }

    .full-width {
      width: 100%;
    }

    /* Material Overrides */
    ::ng-deep .custom-input .mat-form-field-flex {
      background-color: rgba(15, 23, 42, 0.6) !important;
      border-radius: 8px !important;
      border: 1px solid rgba(255, 255, 255, 0.05);
      transition: all 0.2s ease;
    }

    ::ng-deep .custom-input.mat-focused .mat-form-field-flex {
      border-color: #3b82f6 !important;
      background-color: rgba(15, 23, 42, 0.8) !important;
      box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
    }

    ::ng-deep .custom-input .mat-form-field-underline {
      display: none;
    }

    ::ng-deep .custom-input .mat-form-field-label {
      color: #64748b !important;
    }

    ::ng-deep .custom-input input.mat-input-element {
      color: #f8fafc !important;
    }

    ::ng-deep .custom-input mat-icon {
      color: #64748b;
    }

    .glow-btn {
      background: linear-gradient(to right, #2563eb, #4f46e5) !important;
      color: white !important;
      height: 48px;
      border-radius: 8px !important;
      font-size: 1.05rem !important;
      font-weight: 600 !important;
      letter-spacing: 0.5px;
      margin-top: 1rem;
      transition: all 0.3s ease !important;
      box-shadow: 0 4px 15px rgba(37, 99, 235, 0.4) !important;
    }

    .glow-btn:hover:not([disabled]) {
      transform: translateY(-2px);
      box-shadow: 0 8px 25px rgba(37, 99, 235, 0.6) !important;
    }

    .glow-btn[disabled] {
      background: #334155 !important;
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
      margin-top: 2.5rem;
      text-align: center;
      color: #475569;
      font-size: 0.85rem;
    }

    .footer p {
      margin: 0 0 0.5rem 0;
    }

    .footer-links a {
      color: #64748b;
      text-decoration: none;
      transition: color 0.2s;
    }

    .footer-links a:hover {
      color: #94a3b8;
    }

    /* Animations */
    @keyframes fadeDown {
      from { opacity: 0; transform: translateY(-20px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(20px); }
      to { opacity: 1; transform: translateY(0); }
    }

    /* Responsive */
    @media (max-width: 1024px) {
      .super-login-container {
        flex-direction: column;
      }
      .features-panel {
        flex: 1;
        padding: 3rem;
      }
      .carousel-container {
        height: 400px;
      }
      .login-panel {
        flex: none;
        width: 100%;
        padding: 3rem 1.5rem;
        border-left: none;
        border-top: 1px solid rgba(255, 255, 255, 0.05);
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
      image: 'assets/images/design_ui.png',
      title: 'Build the Process',
      description: 'The upcoming Web App Builder will allow you to design, deploy, and scale enterprise applications visually with XCADA.'
    },
    {
      image: 'assets/images/control_ui.png',
      title: 'Monitoring & Control',
      description: 'Real-time telemetry, live SCADA integration, and deep observability across your entire operational fleet.'
    },
    {
      image: 'assets/images/prognostics_ui.png',
      title: 'Prognostics & Lifing',
      description: 'Advanced AI-driven predictive maintenance. Predict domain cycles, equipment failures, and optimize operational lifespans.'
    },
    {
      image: 'assets/images/lifing_ui.png',
      title: 'Performance Optimization',
      description: 'Unlock unprecedented insights with automated reporting, data aggregation, and extreme-scale analytics.'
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

