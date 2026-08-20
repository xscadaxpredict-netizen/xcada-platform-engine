import { Component, OnInit, OnDestroy } from '@angular/core';
import { PlatformService } from '../../_services/platform.service';

@Component({
  selector: 'app-access-monitoring',
  templateUrl: './access-monitoring.component.html',
  styleUrls: ['./access-monitoring.component.css']
})
export class AccessMonitoringComponent implements OnInit, OnDestroy {
  summary = {
    totalLogs: 0,
    uniqueIps: 0,
    mobileCount: 0,
    desktopCount: 0
  };
  logs: any[] = [];
  isLoading = false;
  searchQuery = '';
  autoRefresh = true;
  private intervalId: any;

  displayedColumns: string[] = ['timestamp', 'ip', 'host', 'device', 'request', 'status'];

  constructor(private platformService: PlatformService) {}

  ngOnInit(): void {
    this.loadLogs();
    this.startAutoRefresh();
  }

  ngOnDestroy(): void {
    this.stopAutoRefresh();
  }

  loadLogs(): void {
    this.isLoading = true;
    this.platformService.getAccessLogs(300, this.searchQuery).subscribe({
      next: (data) => {
        this.summary = data.summary || this.summary;
        this.logs = data.logs || [];
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Failed to load access logs:', err);
        this.isLoading = false;
      }
    });
  }

  onSearch(): void {
    this.loadLogs();
  }

  toggleAutoRefresh(): void {
    this.autoRefresh = !this.autoRefresh;
    if (this.autoRefresh) {
      this.startAutoRefresh();
    } else {
      this.stopAutoRefresh();
    }
  }

  startAutoRefresh(): void {
    this.stopAutoRefresh();
    this.intervalId = setInterval(() => {
      if (this.autoRefresh) {
        this.loadLogs();
      }
    }, 4000);
  }

  stopAutoRefresh(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  clearLogs(): void {
    if (confirm('Are you sure you want to clear all recorded access logs?')) {
      this.platformService.clearAccessLogs().subscribe(() => {
        this.loadLogs();
      });
    }
  }

  getDeviceIcon(device: string): string {
    if (device === 'Mobile') return 'smartphone';
    if (device === 'Tablet') return 'tablet';
    return 'computer';
  }

  getStatusClass(statusCode: number): string {
    if (statusCode >= 200 && statusCode < 300) return 'status-2xx';
    if (statusCode >= 300 && statusCode < 400) return 'status-3xx';
    if (statusCode >= 400 && statusCode < 500) return 'status-4xx';
    return 'status-5xx';
  }
}
