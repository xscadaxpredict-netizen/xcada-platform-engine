/**
 * Platform Core - Org Subscriptions Service
 * Handles license assignment, expiry, and broker capacity enforcement
 */

'use strict';

const rbacManager = require('../rbac/rbac.service');
const prisma = rbacManager.prismaService;

class OrgSubscriptionsService {
    /**
     * Assign a subscription to an organization
     * @param {Object} data { orgId, planId, startAt, endAt, customLimits }
     * @param {Object} actor User context (orgId, orgType)
     * @param {Object} tx Prisma transaction client (optional)
     */
    async assignSubscription(data, actor, tx = prisma) {
        const { orgId, planId, startAt, endAt, customLimits } = data;
        const now = new Date();
        const client = tx;

        // 1. Basic Validation
        this._validateDates(new Date(startAt), new Date(endAt), now);

        // 2. Check Plan
        const plan = await client.subscriptionPlan.findUnique({ where: { id: planId } });
        if (!plan) {
            const error = new Error('Subscription plan not found.');
            error.statusCode = 404;
            throw error;
        }

        // 3. Ensure one active subscription per organization
        await this._validateNoActiveSubscription(orgId, client);

        // 4. Broker Capacity Enforcement
        // Validate against Parent Broker if applicable
        const targetOrg = await client.organization.findUnique({
            where: { id: orgId },
            include: { parentOrg: true }
        });

        if (targetOrg?.parentOrg?.type === 'broker') {
            await this._validateBrokerCapacity(targetOrg.parentOrg.id, data, plan, client);
        }

        // 5. Determine limits (Plan defaults or Custom overrides)
        const maxProjects = customLimits?.maxProjects ?? plan.maxProjects;
        const maxTags = customLimits?.maxTags ?? plan.maxTags;
        const maxDevices = customLimits?.maxDevices ?? plan.maxDevices;
        const maxViews = customLimits?.maxViews ?? plan.maxViews;

        // 6. Create Assignment
        const newSub = await client.orgSubscription.create({
            data: {
                orgId,
                planId,
                startAt: new Date(startAt),
                endAt: new Date(endAt),
                status: 'active',
                usedProjects: 0,
                usedTags: 0,
                usedDevices: 0,
                usedViews: 0,
                assignedMaxProjects: customLimits?.maxProjects ?? null,
                assignedMaxTags: customLimits?.maxTags ?? null,
                assignedMaxDevices: customLimits?.maxDevices ?? null,
                assignedMaxViews: customLimits?.maxViews ?? null,
            }
        });

        // 7. Sync Parent Broker's counters (Usage = Sum of client allocations)
        if (targetOrg?.parentOrg?.type === 'broker') {
            await this.adjustBrokerUsage(targetOrg.parentOrg.id, {
                projects: maxProjects,
                tags: maxTags,
                devices: maxDevices,
                views: maxViews
            }, 'increment', client);
        }

        return newSub;
    }

    /**
     * List subscriptions scoped by actor
     */
    async listSubscriptions(actor) {
        const { orgId, orgType } = actor;

        if (orgType === 'provider') {
            return await prisma.orgSubscription.findMany({
                include: { organization: true, plan: true },
                orderBy: { createdAt: 'desc' }
            });
        } else if (orgType === 'broker') {
            // Broker sees their own and their clients'
            return await prisma.orgSubscription.findMany({
                where: {
                    OR: [
                        { orgId: orgId },
                        { organization: { parentOrgId: orgId } }
                    ]
                },
                include: { organization: true, plan: true },
                orderBy: { createdAt: 'desc' }
            });
        } else {
            // Client sees only self
            return await prisma.orgSubscription.findMany({
                where: { orgId: orgId },
                include: { organization: true, plan: true },
                orderBy: { createdAt: 'desc' }
            });
        }
    }

    /**
     * Get specific subscription for an organization
     */
    async getSubscriptionForOrg(orgId, tx = prisma) {
        return await tx.orgSubscription.findFirst({
            where: {
                orgId: orgId,
                status: 'active',
                endAt: { gte: new Date() }
            },
            include: { plan: true }
        });
    }

    /**
     * Get unique subscription by ID (Validation helper)
     */
    async getSubscriptionById(id, tx = prisma) {
        return await tx.orgSubscription.findUnique({
            where: { id },
            include: { plan: true }
        });
    }

    /**
     * Update an existing assignment
     */
    async updateSubscription(id, data, actor) {
        const { status, endAt } = data;

        if (endAt) {
            const sub = await prisma.orgSubscription.findUnique({ where: { id } });
            this._validateDates(sub.startAt, new Date(endAt), new Date());
        }

        const updatedSub = await prisma.orgSubscription.update({
            where: { id },
            data: { status, endAt: endAt ? new Date(endAt) : undefined }
        });

        // Sync Organization Status to match Subscription Status
        if (status) {
            await prisma.organization.update({
                where: { id: updatedSub.orgId },
                data: { status: status }
            });
        }

        return updatedSub;
    }

    /**
     * Revoke / Delete subscription
     */
    async revokeSubscription(id) {
        return await prisma.$transaction(async (tx) => {
            const sub = await tx.orgSubscription.findUnique({
                where: { id },
                include: { organization: { include: { parentOrg: true } } }
            });

            if (!sub) return null;

            // If it's a client sub, decrement parent broker's usage
            if (sub.organization?.parentOrg?.type === 'broker') {
                const projects = sub.assignedMaxProjects ?? sub.plan.maxProjects;
                const tags = sub.assignedMaxTags ?? sub.plan.maxTags;
                const devices = sub.assignedMaxDevices ?? sub.plan.maxDevices;
                const views = sub.assignedMaxViews ?? sub.plan.maxViews;

                await this.adjustBrokerUsage(sub.organization.parentOrgId, {
                    projects,
                    tags,
                    devices,
                    views
                }, 'decrement', tx);
            }

            return await tx.orgSubscription.delete({ where: { id } });
        });
    }

    /**
     * Increment Tag Usage
     */
    async incrementTags(orgId, count = 1) {
        const sub = await this.getSubscriptionForOrg(orgId);
        if (!sub) throw new Error('No active subscription found.');

        return await prisma.orgSubscription.update({
            where: { id: sub.id },
            data: { usedTags: { increment: count } }
        });
    }

    /**
     * Decrement Tag Usage
     */
    async decrementTags(orgId, count = 1) {
        const sub = await this.getSubscriptionForOrg(orgId);
        if (!sub) return;

        return await prisma.orgSubscription.update({
            where: { id: sub.id },
            data: { usedTags: { decrement: count } }
        });
    }

    /**
     * Increment Project Usage
     */
    async incrementProjects(orgId, count = 1) {
        const sub = await this.getSubscriptionForOrg(orgId);
        if (!sub) return;

        return await prisma.orgSubscription.update({
            where: { id: sub.id },
            data: { usedProjects: { increment: count } }
        });
    }

    /**
     * Generic resource adjustment for Brokers
     */
    async adjustBrokerUsage(orgId, limits, mode = 'increment', tx = prisma) {
        const sub = await this.getSubscriptionForOrg(orgId, tx);
        if (!sub) return;

        const data = {};
        const op = mode === 'increment' ? 'increment' : 'decrement';

        if (limits.projects) data.usedProjects = { [op]: limits.projects };
        if (limits.tags) data.usedTags = { [op]: limits.tags };
        if (limits.devices) data.usedDevices = { [op]: limits.devices };
        if (limits.views) data.usedViews = { [op]: limits.views };

        return await tx.orgSubscription.update({
            where: { id: sub.id },
            data
        });
    }

    /**
     * Decrement Device Usage
     */
    async decrementDevices(orgId, count = 1) {
        const sub = await this.getSubscriptionForOrg(orgId);
        if (!sub) return;

        return await prisma.orgSubscription.update({
            where: { id: sub.id },
            data: { usedDevices: { decrement: count } }
        });
    }

    /**
     * Internal: Validate no active subscription
     */
    async _validateNoActiveSubscription(orgId, tx = prisma) {
        const active = await tx.orgSubscription.findFirst({
            where: {
                orgId,
                status: 'active',
                endAt: { gte: new Date() }
            }
        });
        if (active) {
            const error = new Error('This organization already has an active subscription.');
            error.statusCode = 409;
            throw error;
        }
    }

    /**
     * Internal: Validate Broker Capacity
     */
    async _validateBrokerCapacity(brokerOrgId, requestedData, targetPlan, tx = prisma) {
        const brokerSub = await this.getSubscriptionForOrg(brokerOrgId, tx);
        if (!brokerSub) {
            const error = new Error('Broker has no active subscription.');
            error.statusCode = 403;
            throw error;
        }

        // 1. Duration check
        // Allow a 24-hour grace period to account for creation time differences (milliseconds drift)
        // If the requested end date is substantially later than the broker's, then block.
        const gracePeriod = 24 * 60 * 60 * 1000; // 1 Day
        if (new Date(requestedData.endAt).getTime() > (brokerSub.endAt.getTime() + gracePeriod)) {
            const error = new Error('Subscription end date cannot exceed Broker\'s own subscription end date.');
            error.statusCode = 400;
            throw error;
        }

        // 2. Resource Capacity check
        // Pass tx to calculation to ensure consistency
        const capacity = await this.calculateBrokerRemainingCapacity(brokerOrgId, tx);

        const reqProjects = requestedData.customLimits?.maxProjects ?? targetPlan.maxProjects;
        const reqTags = requestedData.customLimits?.maxTags ?? targetPlan.maxTags;
        const reqDevices = requestedData.customLimits?.maxDevices ?? targetPlan.maxDevices;
        const reqViews = requestedData.customLimits?.maxViews ?? targetPlan.maxViews;

        if (reqProjects > capacity.projects ||
            reqTags > capacity.tags ||
            reqDevices > capacity.devices ||
            reqViews > capacity.views) {
            const error = new Error('Broker capacity exceeded for requested limits.');
            error.statusCode = 400;
            throw error;
        }
    }

    /**
     * Calculate Broker's remaining capacity (Subtracting client sub-allocations AND local projects)
     */
    async calculateBrokerRemainingCapacity(brokerOrgId, tx = prisma) {
        const brokerSub = await this.getSubscriptionForOrg(brokerOrgId, tx);
        if (!brokerSub) return { projects: 0, tags: 0, devices: 0, views: 0 };

        // Resolve Org's own total capacity (Plan default OR Custom override)
        const totalProjects = brokerSub.assignedMaxProjects !== null ? brokerSub.assignedMaxProjects : brokerSub.plan.maxProjects;
        const totalTags = brokerSub.assignedMaxTags !== null ? brokerSub.assignedMaxTags : brokerSub.plan.maxTags;
        const totalDevices = brokerSub.assignedMaxDevices !== null ? brokerSub.assignedMaxDevices : brokerSub.plan.maxDevices;
        const totalViews = brokerSub.assignedMaxViews !== null ? brokerSub.assignedMaxViews : brokerSub.plan.maxViews;

        // 1. Sum up client allocations (Subscriptions re-sold to clients)
        const clientsSubs = await tx.orgSubscription.findMany({
            where: {
                organization: { parentOrgId: brokerOrgId },
                status: 'active',
                endAt: { gte: new Date() }
            },
            include: { plan: true }
        });

        const clientAllocated = clientsSubs.reduce((acc, sub) => {
            acc.projects += (sub.assignedMaxProjects !== null ? sub.assignedMaxProjects : sub.plan.maxProjects);
            acc.tags += (sub.assignedMaxTags !== null ? sub.assignedMaxTags : sub.plan.maxTags);
            acc.devices += (sub.assignedMaxDevices !== null ? sub.assignedMaxDevices : sub.plan.maxDevices);
            acc.views += (sub.assignedMaxViews !== null ? sub.assignedMaxViews : sub.plan.maxViews);
            return acc;
        }, { projects: 0, tags: 0, devices: 0, views: 0 });

        // 2. Sum up Org's own project allocations
        const localProjects = await tx.project.findMany({
            where: { orgId: brokerOrgId }
        });

        const localAllocated = localProjects.reduce((acc, p) => {
            acc.projects += 1;
            acc.tags += (p.maxTags || 0);
            acc.devices += (p.maxDevices || 0);
            acc.views += (p.maxViews || 0);
            return acc;
        }, { projects: 0, tags: 0, devices: 0, views: 0 });

        return {
            projects: totalProjects - (clientAllocated.projects + localAllocated.projects),
            tags: totalTags - (clientAllocated.tags + localAllocated.tags),
            devices: totalDevices - (clientAllocated.devices + localAllocated.devices),
            views: totalViews - (clientAllocated.views + localAllocated.views)
        };
    }

    /**
     * Get detailed capacity info for a Broker
     */
    async getBrokerCapacity(brokerOrgId) {
        const brokerSub = await this.getSubscriptionForOrg(brokerOrgId);
        if (!brokerSub) {
            return {
                total: { projects: 0, tags: 0, devices: 0, views: 0 },
                remaining: { projects: 0, tags: 0, devices: 0, views: 0 },
                used: { projects: 0, tags: 0, devices: 0, views: 0 }
            };
        }

        const total = {
            projects: brokerSub.assignedMaxProjects !== null ? brokerSub.assignedMaxProjects : brokerSub.plan.maxProjects,
            tags: brokerSub.assignedMaxTags !== null ? brokerSub.assignedMaxTags : brokerSub.plan.maxTags,
            devices: brokerSub.assignedMaxDevices !== null ? brokerSub.assignedMaxDevices : brokerSub.plan.maxDevices,
            views: brokerSub.assignedMaxViews !== null ? brokerSub.assignedMaxViews : brokerSub.plan.maxViews
        };

        const remaining = await this.calculateBrokerRemainingCapacity(brokerOrgId);

        return {
            total: total,
            remaining: remaining,
            used: {
                projects: total.projects - remaining.projects,
                tags: total.tags - remaining.tags,
                devices: total.devices - remaining.devices,
                views: total.views - remaining.views
            }
        };
    }

    _validateDates(startAt, endAt, now) {
        if (startAt >= endAt) {
            const error = new Error('Start date must be before end date.');
            error.statusCode = 400;
            throw error;
        }
        if (endAt <= now) {
            const error = new Error('End date must be in the future.');
            error.statusCode = 400;
            throw error;
        }
    }
}

module.exports = new OrgSubscriptionsService();
