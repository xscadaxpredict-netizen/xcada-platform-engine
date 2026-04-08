/**
 * Platform Core - Subscription Plans Service
 * Handles CRUD for plan templates and limits
 */

'use strict';

const rbacManager = require('../rbac/rbac.service');
const prisma = rbacManager.prismaService;

class SubscriptionPlansService {
    /**
     * Create a new subscription plan
     * @param {Object} data Plan data (name, maxProjects, maxTags, maxDevices, featuresJson)
     */
    async createPlan(data) {
        console.log('createPlan called with:', data);
        let { name, maxProjects, maxTags, maxDevices, maxViews, featuresJson, validityDays } = data;

        // Default maxViews to maxProjects * 2 if undefined
        if (maxViews === undefined) {
            maxViews = maxProjects * 2;
        }

        // 1. Validate limits
        if (maxProjects < 0 || maxTags < 0 || maxDevices < 0 || maxViews < 0) {
            const error = new Error('Limits (projects, tags, devices, views) must be greater than or equal to 0.');
            error.statusCode = 400;
            throw error;
        }

        // 2. Check for duplicate name
        const existing = await prisma.subscriptionPlan.findUnique({ where: { name } });
        if (existing) {
            const error = new Error(`A subscription plan with the name "${name}" already exists.`);
            error.statusCode = 409;
            throw error;
        }

        // 3. Prepare Features
        let features = featuresJson || {};
        try {
            if (typeof features === 'string') features = JSON.parse(features);
        } catch (e) { features = {}; }

        if (validityDays) {
            features.durationDays = validityDays;
        }

        // 4. Create the plan
        return await prisma.subscriptionPlan.create({
            data: {
                name,
                maxProjects,
                maxTags,
                maxDevices,
                maxViews,
                featuresJson: JSON.stringify(features)
            }
        });
    }

    /**
     * List all subscription plans
     */
    async listPlans() {
        const plans = await prisma.subscriptionPlan.findMany();
        return plans.map(p => this._enrichPlan(p));
    }

    /**
     * Get a specific plan by ID
     * @param {string} id 
     */
    async getPlanById(id) {
        const plan = await prisma.subscriptionPlan.findUnique({ where: { id } });
        if (!plan) {
            const error = new Error('Subscription plan not found.');
            error.statusCode = 404;
            throw error;
        }
        return this._enrichPlan(plan);
    }

    _enrichPlan(plan) {
        if (!plan) return plan;
        if (plan.featuresJson) {
            try {
                const features = JSON.parse(plan.featuresJson);
                if (features.durationDays) {
                    plan.validityDays = features.durationDays;
                }
            } catch (e) { }
        }
        return plan;
    }

    /**
     * Update an existing plan
     * @param {string} id 
     * @param {Object} data 
     */
    async updatePlan(id, data) {
        console.log('updatePlan called with:', id, data);
        const { name, maxProjects, maxTags, maxDevices, maxViews, featuresJson, validityDays } = data;

        // 1. Validate plan exists
        const plan = await prisma.subscriptionPlan.findUnique({ where: { id } });
        if (!plan) {
            const error = new Error('Subscription plan not found.');
            error.statusCode = 404;
            throw error;
        }

        // 2. Validate limits if provided
        if (maxProjects !== undefined && maxProjects < 0) throw this._limitError();
        if (maxTags !== undefined && maxTags < 0) throw this._limitError();
        if (maxDevices !== undefined && maxDevices < 0) throw this._limitError();
        if (maxViews !== undefined && maxViews < 0) throw this._limitError();

        // 3. Check name uniqueness if changed
        if (name && name !== plan.name) {
            const existing = await prisma.subscriptionPlan.findUnique({ where: { name } });
            if (existing) {
                const error = new Error(`A subscription plan with the name "${name}" already exists.`);
                error.statusCode = 409;
                throw error;
            }
        }

        // 4. Prepare updates
        const updateData = {};
        if (name) updateData.name = name;
        if (maxProjects !== undefined) updateData.maxProjects = maxProjects;
        if (maxTags !== undefined) updateData.maxTags = maxTags;
        if (maxDevices !== undefined) updateData.maxDevices = maxDevices;
        if (maxViews !== undefined) updateData.maxViews = maxViews;

        if (featuresJson || validityDays) {
            let features = {};
            try {
                features = plan.featuresJson ? JSON.parse(plan.featuresJson) : {};
            } catch (e) { }

            if (featuresJson) {
                // If featuresJson provided, merge or overwrite? Usually overwrite if passed explicitly, but here we merge to be safe
                const newFeatures = (typeof featuresJson === 'string') ? JSON.parse(featuresJson) : featuresJson;
                features = { ...features, ...newFeatures };
            }
            if (validityDays) {
                features.durationDays = validityDays;
            }
            updateData.featuresJson = JSON.stringify(features);
        }

        return await prisma.subscriptionPlan.update({
            where: { id },
            data: updateData
        });
    }

    /**
     * Delete a plan
     * @param {string} id 
     */
    async deletePlan(id) {
        // 1. Validate plan exists
        const plan = await prisma.subscriptionPlan.findUnique({ where: { id } });
        if (!plan) {
            const error = new Error('Subscription plan not found.');
            error.statusCode = 404;
            throw error;
        }

        // 2. TODO: Check for usage in OrgSubscriptions (Step 4)

        return await prisma.subscriptionPlan.delete({ where: { id } });
    }

    _limitError() {
        const error = new Error('Limits must be greater than or equal to 0.');
        error.statusCode = 400;
        return error;
    }
}

module.exports = new SubscriptionPlansService();
