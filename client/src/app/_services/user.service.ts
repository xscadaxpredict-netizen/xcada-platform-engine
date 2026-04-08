import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class UserService {
    constructor(private http: HttpClient) { }

    getUsers(params: any): Observable<any[]> {
        return this.http.get<any[]>('/api/users', { params });
    }

    setUser(user: any): Observable<any> {
        return this.http.post<any>('/api/users', { params: user });
    }

    removeUser(user: any): Observable<any> {
        return this.http.delete<any>('/api/users', { params: { param: user.username } });
    }

    getGroups(): Observable<any[]> {
        return this.http.get<any[]>('/api/rbac/api/groups');
    }

    getModules(): Observable<any[]> {
        return this.http.get<any[]>('/api/rbac/api/modules');
    }

    getUserEffectivePermissions(userId: any): Observable<any> {
        return this.http.get<any>(`/api/rbac/api/users/${userId}/effective-permissions`);
    }

    resolveGroupPermissions(groupIds: number[]): Observable<any> {
        return this.http.post<any>('/api/rbac/api/groups/resolve-permissions', { groupIds });
    }

    getRoles(params: any): Observable<any[]> {
        return this.http.get<any[]>('/api/roles', { params });
    }
}
