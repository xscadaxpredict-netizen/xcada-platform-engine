import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { Organization, SubscriptionPlan, OrgSubscription } from '../_models/platform';

@Injectable({ providedIn: 'root' })
export class PlatformService {
    public capacityReload$ = new Subject<void>();

    constructor(private http: HttpClient) { }

    getOrganizations(): Observable<Organization[]> {
        return this.http.get<Organization[]>('/api/organizations');
    }

    createOrganization(org: any): Observable<any> {
        return this.http.post<any>('/api/organizations', org);
    }

    updateOrganization(id: string, org: any): Observable<any> {
        return this.http.put<any>(`/api/organizations/${id}`, org);
    }

    deleteOrganization(id: string): Observable<any> {
        return this.http.delete<any>(`/api/organizations/${id}`);
    }

    updateOrganizationStatus(id: string, status: string): Observable<any> {
        return this.http.post<any>(`/api/organizations/${id}/status`, { status });
    }

    getPlans(): Observable<SubscriptionPlan[]> {
        return this.http.get<SubscriptionPlan[]>('/api/subscription-plans');
    }

    createPlan(plan: any): Observable<any> {
        return this.http.post<any>('/api/subscription-plans', plan);
    }

    updatePlan(id: string, plan: any): Observable<any> {
        return this.http.put<any>(`/api/subscription-plans/${id}`, plan);
    }

    deletePlan(id: string): Observable<any> {
        return this.http.delete<any>(`/api/subscription-plans/${id}`);
    }

    getSubscriptions(): Observable<OrgSubscription[]> {
        return this.http.get<OrgSubscription[]>('/api/org-subscriptions');
    }

    assignSubscription(payload: any): Observable<any> {
        return this.http.post<any>('/api/org-subscriptions/broker', payload);
    }

    updateSubscription(id: string, payload: any): Observable<any> {
        return this.http.post<any>(`/api/org-subscriptions/${id}`, payload);
    }

    getProjects(): Observable<any[]> {
        return this.http.get<any[]>('/api/projects');
    }
    getBrokerCapacity(): Observable<any> {
        return this.http.get<any>('/api/org-subscriptions/capacity');
    }

    getAccessLogs(limit: number = 200, search: string = ''): Observable<any> {
        return this.http.get<any>(`/api/access-logs?limit=${limit}&search=${encodeURIComponent(search)}`);
    }

    clearAccessLogs(): Observable<any> {
        return this.http.delete<any>('/api/access-logs');
    }
}
