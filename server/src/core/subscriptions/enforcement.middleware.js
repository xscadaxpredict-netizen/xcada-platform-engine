/**
 * Platform Core - Enforcement Middleware
 * Enforces subscription validity and resource limits at runtime
 */

'use strict';

const orgSubsService = require('../orgSubscriptions/orgSubscriptions.service');

module.exports = {
    /**
     * Enforce limits during data modification
     * @param {string} actionType - The type of action (e.g., 'set-device')
     */
    enforceLimits: function (actionType) {
        return async (req, res, next) => {
            const orgId = req.userOrgId;
            const orgType = req.userOrgType;
            const hasActiveSubscription = req.userHasActiveSubscription;
            const runtime = req.app.get('runtime');

            // 1. Provider Bypass
            if (orgType === 'provider') return next();

            // 2. Subscription Validity Check
            if (!orgId || !hasActiveSubscription) {
                return res.status(403).json({ error: 'subscription_inactive', message: 'An active subscription is required for this operation.' });
            }

            try {
                // Resolve Subscription and Plan
                const sub = await orgSubsService.getSubscriptionForOrg(orgId);
                if (!sub) throw new Error('Subscription inactive.');

                const { cmd, data } = req.body;

                // 3. Resource Specific Enforcement
                if (actionType === 'project-data') {
                    if (cmd === 'set-device') {
                        const deviceId = data.id;
                        const newTagsCount = Object.keys(data.tags || {}).length;

                        // Check if device exists in SCADA runtime
                        const existingDevice = runtime.project.getDevice(data.name);
                        const isNewDevice = !existingDevice;

                        // Device Limit
                        if (isNewDevice && sub.usedDevices >= sub.plan.maxDevices) {
                            return res.status(400).json({ error: 'limit_reached', message: 'Device limit reached for your subscription.' });
                        }

                        // Tag Limit
                        const existingTagsCount = existingDevice ? Object.keys(existingDevice.tags || {}).length : 0;
                        const tagDelta = newTagsCount - existingTagsCount;

                        if (sub.usedTags + tagDelta > sub.plan.maxTags) {
                            return res.status(400).json({ error: 'limit_reached', message: 'Tag limit reached for your subscription.' });
                        }

                        // Attach usage metadata to request for post-processing if needed
                        req.enforcement = {
                            isNewDevice,
                            tagDelta,
                            orgId
                        };
                    } else if (cmd === 'set-view') {
                        let existingView = false;
                        try {
                            const pdata = await runtime.project.getProject();
                            if (pdata && pdata.hmi && pdata.hmi.views) {
                                existingView = pdata.hmi.views.find(v => v.id === data.id);
                            }
                        } catch (e) {}

                        const isNewView = !existingView;

                        if (isNewView && sub.usedViews >= sub.plan.maxViews) {
                            return res.status(400).json({ error: 'limit_reached', message: 'Views limit reached for your subscription.' });
                        }

                        req.enforcement = {
                            isNewView,
                            orgId
                        };
                    }
                }

                next();
            } catch (err) {
                console.error('Enforcement Middleware Error:', err);
                res.status(403).json({ error: 'enforcement_error', message: err.message });
            }
        };
    }
};
