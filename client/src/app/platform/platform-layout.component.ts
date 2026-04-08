import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../_services/auth.service';
import { PlatformService } from '../_services/platform.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-platform-layout',
  templateUrl: './platform-layout.component.html',
  styleUrls: ['./platform-layout.component.css']
})
export class PlatformLayoutComponent implements OnInit, OnDestroy {
  isBroker = false;
  isProvider = false;
  isClient = false;
  isProjectUser = false;
  brokerCapacity: any = null;
  private capSub: Subscription;

  constructor(
    private authService: AuthService,
    private router: Router,
    private platformService: PlatformService
  ) { }

  ngOnInit() {
    const user = this.authService.currentUserValue;
    this.isProjectUser = user?.userType === 'project';
    this.isBroker = user?.orgType === 'broker' && !this.isProjectUser;
    this.isProvider = (user?.orgType === 'provider' || !user?.orgId) && !this.isProjectUser;
    this.isClient = user?.orgType === 'client' && !this.isProjectUser;

    if (this.isBroker || this.isClient) {
      this.loadCapacity();
      this.capSub = this.platformService.capacityReload$.subscribe(() => {
        this.loadCapacity();
      });
    }
  }

  ngOnDestroy() {
    if (this.capSub) {
      this.capSub.unsubscribe();
    }
  }

  loadCapacity() {
    this.platformService.getBrokerCapacity().subscribe({
      next: (cap) => this.brokerCapacity = cap,
      error: (err) => console.error('Error loading capacity', err)
    });
  }

  get currentUser() {
    return this.authService.currentUserValue;
  }

  onLogout() {
    this.authService.signOut();
    this.router.navigate(['/login']);
  }
}
