import { Component, Input, OnInit } from '@angular/core';
import { OrgSubscription } from '../../_models/platform';

@Component({
    selector: 'app-usage-monitor',
    templateUrl: './usage-monitor.component.html',
    styleUrls: ['./usage-monitor.component.scss']
})
export class UsageMonitorComponent implements OnInit {
    @Input() subscription: OrgSubscription;

    constructor() { }

    ngOnInit(): void { }

    getPercentage(used: number, max: number): number {
        if (!max) return 0;
        return Math.min((used / max) * 100, 100);
    }

    getColor(used: number, max: number): string {
        const pct = this.getPercentage(used, max);
        if (pct >= 90) return '#f44336'; // Red
        if (pct >= 70) return '#ff9800'; // Orange
        return '#2196f3'; // FUXA Blue
    }
}
