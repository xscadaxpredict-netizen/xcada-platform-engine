export interface Organization {
    id: string;
    name: string;
    type: string;
    status: string;
    createdAt?: Date;
    parentOrgId?: string;
    parentOrg?: Organization;
    subscriptions?: OrgSubscription[];
}

export interface SubscriptionPlan {
    id: string;
    name: string;
    maxProjects: number;
    maxTags: number;
    maxDevices: number;
    maxViews: number;
    validityDays: number;
    featuresJson?: string;
}

export interface OrgSubscription {
    id: string;
    orgId: string;
    planId: string;
    status: string;
    startAt: Date;
    endAt: Date;
    usedProjects: number;
    usedTags: number;
    usedDevices: number;
    usedViews: number;
    assignedMaxProjects?: number;
    assignedMaxTags?: number;
    assignedMaxDevices?: number;
    assignedMaxViews?: number;
    plan?: SubscriptionPlan;
    organization?: Organization;
}

export interface User {
    id: number;
    username: string;
    fullName: string;
    email?: string;
    orgId?: string;
    orgType?: string;
    userType?: string;
    groups?: any[];
    permissions?: string[];
    token?: string;
}
