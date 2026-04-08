/**
 * Platform Core - Projects Controller
 * REST API for platform-level project management
 */

'use strict';

const express = require('express');
const projectsService = require('./projects.service');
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
            // Context enriched by JWT middleware in Step 5
            return {
                userId: req.userId,
                orgId: req.userOrgId,
                orgType: req.userOrgType,
                hasActiveSubscription: req.userHasActiveSubscription,
                userType: req.userType
            };
        };

        /**
         * POST /api/projects
         * Create a new project
         */
        app.post('/', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const project = await projectsService.createProject(req.body, actor);
                res.status(201).json(project);
            } catch (err) {
                runtime.logger.error(`POST /api/projects error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'creation_error', message: err.message });
            }
        });

        /**
         * GET /api/projects
         * List projects (Scoped)
         */
        app.get('/', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const projects = await projectsService.listProjects(actor);
                res.json(projects);
            } catch (err) {
                runtime.logger.error(`GET /api/projects error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'listing_error', message: err.message });
            }
        });

        /**
         * PUT /api/projects/:id
         * Update project limits and details
         */
        app.put('/:id', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const project = await projectsService.updateProject(req.params.id, req.body, actor);
                res.json(project);
            } catch (err) {
                runtime.logger.error(`PUT /api/projects/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'update_error', message: err.message });
            }
        });

        /**
         * GET /api/projects/:id
         * Get one project
         */
        app.get('/:id', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const project = await projectsService.getProjectById(req.params.id, actor);
                res.json(project);
            } catch (err) {
                runtime.logger.error(`GET /api/projects/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'get_error', message: err.message });
            }
        });

        /**
         * DELETE /api/projects/:id
         * Delete project
         */
        app.delete('/:id', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                await projectsService.deleteProject(req.params.id, actor);
                res.status(204).end();
            } catch (err) {
                runtime.logger.error(`DELETE /api/projects/${req.params.id} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'delete_error', message: err.message });
            }
        });

        /**
         * GET /api/projects/:id/users
         * Get project users
         */
        app.get('/:id/users', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const users = await projectsService.getProjectUsers(req.params.id, actor);
                res.json(users);
            } catch (err) {
                runtime.logger.error(`GET /api/projects/${req.params.id}/users error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'get_users_error', message: err.message });
            }
        });

        /**
         * POST /api/projects/:id/users
         * Add or update project user
         */
        app.post('/:id/users', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const updatedUser = await projectsService.addProjectUser(req.params.id, req.body, actor);
                res.status(201).json(updatedUser);
            } catch (err) {
                runtime.logger.error(`POST /api/projects/${req.params.id}/users error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'add_user_error', message: err.message });
            }
        });

        /**
         * DELETE /api/projects/:id/users/:userId
         * Remove project user
         */
        app.delete('/:id/users/:userId', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                await projectsService.removeProjectUser(req.params.id, req.params.userId, actor);
                res.status(204).end();
            } catch (err) {
                runtime.logger.error(`DELETE /api/projects/${req.params.id}/users/${req.params.userId} error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'remove_user_error', message: err.message });
            }
        });

        return app;
    }
};
