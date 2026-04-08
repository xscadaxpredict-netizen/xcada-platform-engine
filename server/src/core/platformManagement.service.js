/**
 * Platform Core - Platform Management Service
 * Orchestrator service for complex multi-step operations like Org + Subscription creation
 */

'use strict';

const rbacManager = require('./rbac/rbac.service');
const organisationsService = require('./organizations/organizations.service');
const orgSubscriptionsService = require('./orgSubscriptions/orgSubscriptions.service');

const prisma = rbacManager.prismaService;

class PlatformManagementService {

    /**
     * Atomically create an Organization and optionally assign a Subscription Plan
     * @param {Object} orgData { name, type, parentOrgId }
     * @param {Object} planData { planId, customLimits? } (Optional)
     * @param {Object} actor User context
     */
    async createOrganizationWithPlan(orgData, planData, actor) {
        require('fs').appendFileSync('debug.log', `[PlatformManagement] createOrganizationWithPlan called. Actor: ${JSON.stringify(actor)}\n`);
        console.log('[PlatformManagement] createOrganizationWithPlan called');
        console.log('[PlatformManagement] Actor:', JSON.stringify(actor));
        // Use Interactive Transaction
        // This ensures both operations succeed or fail together
        return await prisma.$transaction(async (tx) => {
            // 1. Create Organization (Uses tx for strict validation inside service)
            const newOrg = await organisationsService.createOrganization(orgData, actor, tx);

            // 2. Assign Subscription (if plan provided)
            if (planData && planData.planId) {
                // Fetch Plan to get Duration
                const plan = await tx.subscriptionPlan.findUnique({ where: { id: planData.planId } });
                if (!plan) throw new Error('Subscription Plan not found.');

                // Determine duration from Plan features (default 365 days)
                let durationDays = 365;
                if (plan.featuresJson) {
                    try {
                        const features = JSON.parse(plan.featuresJson);
                        if (features.durationDays) {
                            durationDays = parseInt(features.durationDays);
                        } else if (features.duration) {
                            // Fallback for legacy plans with months
                            durationDays = parseInt(features.duration) * 30;
                        }
                    } catch (e) { /* ignore parse error */ }
                }

                const now = new Date();
                let startAt = planData.startDate ? new Date(planData.startDate) : now;
                let endAt = new Date(startAt);

                // Add Duration (Days)
                endAt.setDate(endAt.getDate() + durationDays);

                // If Broker is creating, clamp endAt to Broker's endAt
                if (actor.orgType === 'broker') {
                    const brokerSub = await orgSubscriptionsService.getSubscriptionForOrg(actor.orgId, tx);
                    if (brokerSub) {
                        if (endAt > brokerSub.endAt) {
                            endAt = brokerSub.endAt;
                        }
                    } else {
                        // Should have been caught by validation, but safety check
                        throw new Error('Broker has no active subscription.');
                    }
                }

                await orgSubscriptionsService.assignSubscription({
                    orgId: newOrg.id,
                    planId: planData.planId,
                    startAt,
                    endAt,
                    customLimits: planData.customLimits
                }, actor, tx);

                // Attach subscription status to response?
                newOrg.hasSubscription = true;
            }

            return newOrg;
        });
    }
}

module.exports = new PlatformManagementService();
