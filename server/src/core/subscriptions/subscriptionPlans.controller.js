/**
 * Platform Core - Subscription Plans Controller
 * REST API for subscription plan template management
 */

'use strict';

const express = require('express');
const subscriptionPlansService = require('./subscriptionPlans.service');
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
         * Helper to verify Provider role
         */
        const isProvider = async (req, res, next) => {
            try {
                const orgId = req.user.orgId;
                let orgType = req.user.orgType;

                // Fallback for Step 2/3 before Step 5 (Auth context) is done
                if (!orgType && orgId) {
                    const org = await organizationsService.getOrganizationById(orgId);
                    orgType = org ? org.type : null;
                }

                // Temporary: Legacy admin fix
                if (!orgId) orgType = 'provider';

                if (orgType !== 'provider') {
                    return res.status(403).json({ error: 'access_denied', message: 'Only Providers can manage subscription plans.' });
                }
                next();
            } catch (err) {
                res.status(500).json({ error: 'internal_error', message: err.message });
            }
        };

        /**
         * Helper to verify Provider OR Broker role (Read Access)
         */
        const canReadPlans = async (req, res, next) => {
            try {
                const orgId = req.user.orgId;
                let orgType = req.user.orgType;

                if (!orgType && orgId) {
                    const org = await organizationsService.getOrganizationById(orgId);
                    orgType = org ? org.type : null;
                }
                if (!orgId) orgType = 'provider'; // Legacy admin

                // Normalize
                orgType = orgType?.toLowerCase();

                if (orgType !== 'provider' && orgType !== 'broker') {
                    return res.status(403).json({ error: 'access_denied', message: 'Access denied.' });
                }
                next();
            } catch (err) {
                res.status(500).json({ error: 'internal_error', message: err.message });
            }
        };

        /**
         * GET /api/platform/subscription-plans
         * List all plans (Provider & Broker)
         */
        app.get('/', secureFnc, canReadPlans, async (req, res) => {
            try {
                const plans = await subscriptionPlansService.listPlans();
                res.json(plans);
            } catch (err) {
                runtime.logger.error(`GET /api/platform/subscription-plans error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'listing_error', message: err.message });
            }
        });

        /**
         * GET /api/platform/subscription-plans/:id
         * Get one plan (Provider & Broker)
         */
        app.get('/:id', secureFnc, canReadPlans, async (req, res) => {
            try {
                const plan = await subscriptionPlansService.getPlanById(req.params.id);
                res.json(plan);
            } catch (err) {
                runtime.logger.error(`GET /api/platform/subscription-plans/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'get_error', message: err.message });
            }
        });

        /**
         * POST /api/platform/subscription-plans
         * Create a new plan (Provider only)
         */
        app.post('/', secureFnc, isProvider, async (req, res) => {
            try {
                const newPlan = await subscriptionPlansService.createPlan(req.body);
                res.status(201).json(newPlan);
            } catch (err) {
                runtime.logger.error(`POST /api/platform/subscription-plans error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'creation_error', message: err.message });
            }
        });

        /**
         * PUT /api/platform/subscription-plans/:id
         * Update an existing plan (Provider only)
         */
        app.put('/:id', secureFnc, isProvider, async (req, res) => {
            try {
                const updatedPlan = await subscriptionPlansService.updatePlan(req.params.id, req.body);
                res.json(updatedPlan);
            } catch (err) {
                runtime.logger.error(`PUT /api/platform/subscription-plans/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'update_error', message: err.message });
            }
        });

        /**
         * DELETE /api/platform/subscription-plans/:id
         * Delete a plan (Provider only)
         */
        app.delete('/:id', secureFnc, isProvider, async (req, res) => {
            try {
                await subscriptionPlansService.deletePlan(req.params.id);
                res.status(204).end();
            } catch (err) {
                runtime.logger.error(`DELETE /api/platform/subscription-plans/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'delete_error', message: err.message });
            }
        });

        return app;
    }
};
