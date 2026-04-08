/**
 * Platform Core - Org Subscriptions Controller
 * REST API for license assignment and tracking
 */

'use strict';

const express = require('express');
const orgSubscriptionsService = require('./orgSubscriptions.service');
const organizationsService = require('../organizations/organizations.service');

var runtime;
var secureFnc;
var checkGroupsFnc;

module.exports = {
    init: function (_runtime, _secureFnc, _checkGroupsFnc) {
        runtime = _runtime;
        secureFnc = _secureFnc;
        checkGroupsFnc = _checkGroupsFnc;
    },

    app: function () {
        const app = express();

        /**
         * Auth Helpers
         */
        const resolveUserContext = async (req) => {
            const orgId = req.user.orgId;
            let orgType = req.user.orgType;
            if (!orgType && orgId) {
                const org = await organizationsService.getOrganizationById(orgId);
                orgType = org ? org.type : null;
            }
            if (!orgId) orgType = 'provider'; // Legacy admin
            return { orgId, orgType };
        };

        /**
         * GET /api/platform/org-subscriptions/capacity
         * GET Broker Capacity
         */
        app.get("/capacity", secureFnc, async function (req, res) {
            const orgType = req.user && req.user.orgType;
            if (orgType !== 'broker' && orgType !== 'client') {
                return res.json(null);
            }

            try {
                const capacity = await orgSubscriptionsService.getBrokerCapacity(req.user.orgId);
                res.json(capacity);
            } catch (err) {
                res.status(500).json({ error: "internal_error", message: err.message });
            }
        });

        /**
         * GET /api/platform/org-subscriptions
         * List subscriptions (Scoped)
         */
        app.get('/', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const results = await orgSubscriptionsService.listSubscriptions(actor);
                res.json(results);
            } catch (err) {
                runtime.logger.error(`GET /api/platform/org-subscriptions error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'listing_error', message: err.message });
            }
        });

        /**
         * GET /api/platform/org-subscriptions/:orgId
         * Get active subscription for specific org
         */
        app.get('/:orgId', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const { orgId } = req.params;

                // Scoping Check: Broker can only see self or own clients
                if (actor.orgType === 'broker') {
                    if (orgId !== actor.orgId) {
                        const targetOrg = await organizationsService.getOrganizationById(orgId);
                        if (!targetOrg || targetOrg.parentOrgId !== actor.orgId) {
                            return res.status(403).json({ error: 'access_denied', message: 'You can only view subscriptions of your own clients.' });
                        }
                    }
                } else if (actor.orgType === 'client') {
                    if (orgId !== actor.orgId) {
                        return res.status(403).json({ error: 'access_denied', message: 'You can only view your own subscription.' });
                    }
                }

                const sub = await orgSubscriptionsService.getSubscriptionForOrg(orgId);
                if (!sub) return res.status(404).json({ error: 'not_found', message: 'No active subscription found.' });
                res.json(sub);
            } catch (err) {
                runtime.logger.error(`GET /api/platform/org-subscriptions/${req.params.orgId} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'get_error', message: err.message });
            }
        });

        /**
         * POST /api/platform/org-subscriptions
         * Assign subscription (Provider only)
         */
        app.post('/', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                if (actor.orgType !== 'provider') {
                    return res.status(403).json({ error: 'access_denied', message: 'Only Providers can use this endpoint.' });
                }

                const newSub = await orgSubscriptionsService.assignSubscription(req.body, actor);
                res.status(201).json(newSub);
            } catch (err) {
                runtime.logger.error(`POST /api/platform/org-subscriptions error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'assignment_error', message: err.message });
            }
        });

        /**
         * POST /api/broker/org-subscriptions
         * Broker assigning subscription to their own client
         */
        app.post('/broker', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                if (actor.orgType !== 'broker' && actor.orgType !== 'provider') {
                    return res.status(403).json({ error: 'access_denied', message: 'Only Brokers or Providers can assign subscriptions to clients.' });
                }

                const { orgId } = req.body;

                // Broker Restriction: Must be own client
                if (actor.orgType === 'broker') {
                    const targetOrg = await organizationsService.getOrganizationById(orgId);
                    if (!targetOrg || targetOrg.parentOrgId !== actor.orgId) {
                        return res.status(403).json({ error: 'access_denied', message: 'You can only assign subscriptions to your own clients.' });
                    }
                }

                const newSub = await orgSubscriptionsService.assignSubscription(req.body, actor);
                res.status(201).json(newSub);
            } catch (err) {
                runtime.logger.error(`POST /api/broker/org-subscriptions error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'broker_assignment_error', message: err.message });
            }
        });

        /**
         * PATCH /api/platform/org-subscriptions/:id
         * Update subscription (dates/status)
         */
        app.post('/:id', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);

                // Provider or Broker can manage
                if (actor.orgType !== 'provider') {
                    if (actor.orgType === 'broker') {
                        // 1. Get Subscription to check ownership
                        const sub = await orgSubscriptionsService.getSubscriptionById(req.params.id);
                        if (!sub) {
                            return res.status(404).json({ error: 'not_found', message: 'Subscription not found.' });
                        }

                        // 2. Check Hierarchy
                        const targetOrg = await organizationsService.getOrganizationById(sub.orgId);

                        if (!targetOrg || targetOrg.parentOrgId !== actor.orgId) {
                            return res.status(403).json({ error: 'access_denied', message: 'You can only manage subscriptions for your own clients.' });
                        }
                    } else {
                        return res.status(403).json({ error: 'access_denied', message: 'Only Providers and Brokers can update subscriptions.' });
                    }
                }

                const updated = await orgSubscriptionsService.updateSubscription(req.params.id, req.body, actor);
                res.json(updated);
            } catch (err) {
                runtime.logger.error(`PATCH /api/platform/org-subscriptions/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'update_error', message: err.message });
            }
        });

        /**
         * DELETE /api/platform/org-subscriptions/:id
         * Revoke subscription (Provider only)
         */
        app.delete('/:id', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                if (actor.orgType !== 'provider') {
                    return res.status(403).json({ error: 'access_denied', message: 'Only Providers can revoke subscriptions.' });
                }

                await orgSubscriptionsService.revokeSubscription(req.params.id);
                res.status(204).end();
            } catch (err) {
                runtime.logger.error(`DELETE /api/platform/org-subscriptions/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'revoke_error', message: err.message });
            }
        });



        return app;
    }
};
