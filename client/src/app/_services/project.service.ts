import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
    providedIn: 'root'
})
export class ProjectService {
    private apiUrl = '/api/projects';

    constructor(private http: HttpClient) { }

    getAll(): Observable<any[]> {
        return this.http.get<any[]>(this.apiUrl);
    }

    getById(id: string): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/${id}`);
    }

    create(project: any): Observable<any> {
        return this.http.post<any>(this.apiUrl, project);
    }

    update(id: string, project: any): Observable<any> {
        return this.http.put<any>(`${this.apiUrl}/${id}`, project);
    }

    delete(id: string): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`);
    }

    // Project Users APIs
    getProjectUsers(projectId: string): Observable<any[]> {
        return this.http.get<any[]>(`${this.apiUrl}/${projectId}/users`);
    }

    addProjectUser(projectId: string, data: any): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${projectId}/users`, data);
    }

    removeProjectUser(projectId: string, userId: string): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${projectId}/users/${userId}`);
    }

    // Docker Orchestration APIs
    launch(id: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/launch`, {});
    }

    stop(id: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/stop`, {});
    }

    getStatus(id: string): Observable<any> {
        return this.http.get<any>(`${this.apiUrl}/${id}/status`);
    }

    updateContainer(id: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/update-container`, {});
    }
}
