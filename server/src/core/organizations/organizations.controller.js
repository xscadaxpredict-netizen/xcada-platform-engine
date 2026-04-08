/**
 * Platform Core - Organizations Controller
 * REST API for organization management
 */

'use strict';

const express = require('express');
const organizationsService = require('./organizations.service');
const authJwt = require('../auth/jwt.service');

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
         * GET /api/platform/orgs
         * List organizations scoped to the user
         */
        app.get('/', secureFnc, async (req, res) => {
            try {
                // For now, extract from JWT and fall back to DB lookup if orgType is missing
                // This will be optimized in Step 5 (Auth context enrichment)
                const userContext = {
                    orgId: req.user.orgId,
                    orgType: req.user.orgType
                };

                // Fallback if JWT doesn't have org info yet
                if (!userContext.orgType && userContext.orgId) {
                    const org = await organizationsService.getOrganizationById(userContext.orgId);
                    userContext.orgType = org ? org.type : null;
                }

                // Temporary: If no orgId (legacy admin), assume provider
                if (!userContext.orgId) {
                    userContext.orgType = 'provider';
                }

                const orgs = await organizationsService.getOrganizationsForUser(userContext);
                res.json(orgs);
            } catch (err) {
                runtime.logger.error(`GET /api/platform/orgs error: ${err.message}`);
                res.status(400).json({ error: 'listing_error', message: err.message });
            }
        });

        /**
         * GET /api/platform/orgs/tree
         * Full tree (Provider only)
         */
        app.get('/tree', secureFnc, async (req, res) => {
            try {
                // Authorization check: Provider only
                const orgId = req.user.orgId;
                let orgType = req.user.orgType;

                if (!orgType && orgId) {
                    const org = await organizationsService.getOrganizationById(orgId);
                    orgType = org ? org.type : null;
                }

                if (!orgId) orgType = 'provider'; // Legacy admin fix

                if (orgType !== 'provider') {
                    return res.status(403).json({ error: 'access_denied', message: 'Only Providers can access the full tree.' });
                }

                const tree = await organizationsService.getOrganizationTree();
                res.json(tree);
            } catch (err) {
                runtime.logger.error(`GET /api/platform/orgs/tree error: ${err.message}`);
                res.status(400).json({ error: 'tree_error', message: err.message });
            }
        });

        /**
         * POST /api/platform/orgs
         * Create a new organization
         */
        app.post('/', secureFnc, async (req, res) => {
            try {
                // Authorization Scoping
                const userOrgId = req.user.orgId;
                let userOrgType = req.user.orgType;

                if (!userOrgType && userOrgId) {
                    const org = await organizationsService.getOrganizationById(userOrgId);
                    userOrgType = org ? org.type : null;
                }

                if (!userOrgId) {
                    userOrgType = 'provider'; // Legacy admin fix
                    // Fetch the actual Provider Organization ID to ensure actor context is complete
                    const providerOrg = await organizationsService.getProviderOrganization();
                    if (providerOrg) {
                        req.user.orgId = providerOrg.id;
                    }
                }


                const { name, type, parentOrgId, planId, startDate, customLimits } = req.body;

                console.log('[DEBUG] POST /api/platform/orgs');
                // Ensure req.user exists
                if (!req.user) {
                    console.log('[DEBUG] req.user is undefined! Access denied.');
                    return res.status(401).json({ error: 'unauthorized', message: 'Authentication required' });
                }

                const actor = { ...req.user, orgType: userOrgType };
                console.log('[DEBUG] User:', JSON.stringify(req.user));
                console.log('[DEBUG] Actor:', JSON.stringify(actor));
                console.log('[DEBUG] Body:', JSON.stringify(req.body));

                // Preliminary Access Control (Service enforces strict rules, but we fail fast here)
                // Provider -> Create any
                // Broker -> Delegate to Service (Allowed to create Broker/Client if valid)
                // Client -> Cannot create

                if (userOrgType === 'client') {
                    return res.status(403).json({ error: 'access_denied', message: 'Clients cannot create organizations.' });
                }

                // Delegate to Orchestrator
                const platformManagementService = require('../platformManagement.service');
                const newOrg = await platformManagementService.createOrganizationWithPlan(
                    { name, type, parentOrgId },
                    planId ? { planId, startDate, customLimits } : null,
                    actor
                );

                res.status(201).json(newOrg);
            } catch (err) {
                runtime.logger.error(`POST /api/platform/orgs error: ${err.message}`);

                // Map errors to HTTP Status Codes
                if (err.statusCode) {
                    return res.status(err.statusCode).json({ error: 'creation_error', message: err.message });
                }

                res.status(400).json({ error: 'creation_error', message: err.message });
            }
        });

        /**
         * PATCH /api/platform/orgs/:id/status
         * Update organization status
         */
        app.patch('/:id/status', secureFnc, async (req, res) => {
            try {
                const { id } = req.params;
                const { status } = req.body;

                // Authorization check
                const userOrgId = req.user.orgId;
                let userOrgType = req.user.orgType;

                if (!userOrgType && userOrgId) {
                    const org = await organizationsService.getOrganizationById(userOrgId);
                    userOrgType = org ? org.type : null;
                }
                if (!userOrgId) userOrgType = 'provider';

                if (userOrgType !== 'provider') {
                    if (userOrgType === 'broker') {
                        const targetOrg = await organizationsService.getOrganizationById(id);
                        if (!targetOrg || targetOrg.parentOrgId !== userOrgId) {
                            return res.status(403).json({ error: 'access_denied', message: 'Unauthorized organization access.' });
                        }
                    } else {
                        return res.status(403).json({ error: 'access_denied', message: 'Unauthorized status update.' });
                    }
                }

                const updatedOrg = await organizationsService.updateStatus(id, status);
                res.json(updatedOrg);
            } catch (err) {
                runtime.logger.error(`PATCH /api/platform/orgs status error: ${err.message}`);
                res.status(400).json({ error: 'update_error', message: err.message });
            }
        });

        /**
         * PUT /api/platform/orgs/:id
         * Update organization details
         */
        app.put('/:id', secureFnc, async (req, res) => {
            try {
                const { id } = req.params;
                const data = req.body; // { name, type... }

                const userOrgId = req.user.orgId;
                let userOrgType = req.user.orgType;
                if (!userOrgId) userOrgType = 'provider'; // Legacy fix

                // Check permissions
                if (userOrgType !== 'provider') {
                    if (userOrgType === 'broker') {
                        const targetOrg = await organizationsService.getOrganizationById(id);
                        if (!targetOrg || targetOrg.parentOrgId !== userOrgId) {
                            return res.status(403).json({ error: 'access_denied', message: 'Unauthorized.' });
                        }
                    } else {
                        return res.status(403).json({ error: 'access_denied', message: 'Unauthorized.' });
                    }
                }

                const updated = await organizationsService.updateOrganization(id, data);
                res.json(updated);
            } catch (err) {
                runtime.logger.error(`PUT /api/platform/orgs/:id error: ${err.message}`);
                res.status(400).json({ error: 'update_error', message: err.message });
            }
        });

        /**
         * DELETE /api/platform/orgs/:id
         * Delete organization
         */
        app.delete('/:id', secureFnc, async (req, res) => {
            try {
                const { id } = req.params;
                const userOrgId = req.user.orgId;
                let userOrgType = req.user.orgType; // Usually retrieved via authJwt, but we fallback

                if (!userOrgId) userOrgType = 'provider';

                if (userOrgType !== 'provider') {
                    if (userOrgType === 'broker') {
                        const targetOrg = await organizationsService.getOrganizationById(id);
                        // Can only delete if parent is self
                        if (!targetOrg || targetOrg.parentOrgId !== userOrgId) {
                            return res.status(403).json({ error: 'access_denied', message: 'You can only delete your own child organizations.' });
                        }
                    } else {
                        return res.status(403).json({ error: 'access_denied', message: 'Only Providers and Brokers can delete organizations.' });
                    }
                }

                await organizationsService.deleteOrganization(id);
                res.status(204).end();
            } catch (err) {
                runtime.logger.error(`DELETE /api/platform/orgs/:id error: ${err.message}`);
                res.status(400).json({ error: 'delete_error', message: err.message });
            }
        });

        return app;
    }
};
