/**
 * Platform Core - Projects Controller
 * REST API for platform-level project management
 */

'use strict';

const express = require('express');
const projectsService = require('./projects.service');
const organizationsService = require('../organizations/organizations.service');
const fuxaLifecycleService = require('../fuxa/fuxaLifecycle.service');
const fuxaLimitService = require('../fuxa/fuxaLimit.service');
const usageSyncService = require('../fuxa/usageSync.service');
const jwtService = require('../auth/jwt.service');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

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
                let projects = await projectsService.listProjects(actor);
                await Promise.all(projects.map(project => usageSyncService.syncProject(project.id)));
                projects = await projectsService.listProjects(actor);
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
                if (
                    req.body.maxTags !== undefined ||
                    req.body.maxDevices !== undefined ||
                    req.body.maxViews !== undefined
                ) {
                    await fuxaLimitService.updateLimits(project.orgId, project.id, {
                        memoryMB: 512,
                        maxTags: project.maxTags,
                        maxDevices: project.maxDevices,
                        maxViews: project.maxViews
                    });
                }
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

        /**
         * GET /api/projects/:id/status
         * Get project docker container status
         */
        app.get('/:id/status', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                await projectsService.getProjectById(req.params.id, actor); // check access
                const status = await fuxaLifecycleService.getStatus(req.params.id);
                res.json(status);
            } catch (err) {
                runtime.logger.error(`GET /api/projects/${req.params.id}/status error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'get_status_error', message: err.message });
            }
        });

        /**
         * POST /api/projects/:id/launch
         * Start project docker container
         */
        app.post('/:id/launch', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const project = await projectsService.getProjectById(req.params.id, actor);
                const limits = { memoryMB: 512, maxTags: project.maxTags, maxDevices: project.maxDevices, maxViews: project.maxViews }; 
                
                // Write limits dynamically so FUXA can read them
                await fuxaLimitService.updateLimits(project.orgId, project.id, limits);

                const result = await fuxaLifecycleService.startProject(project.orgId, project.id, limits);
                usageSyncService.syncProject(project.id).catch(() => {});
                const hostHeader = req.get('host') || 'localhost';
                const hostParts = hostHeader.split(':');
                let hostName = hostParts[0];
                if (hostName.startsWith('www.')) {
                    hostName = hostName.substring(4);
                }
                const hostPort = hostParts[1] ? `:${hostParts[1]}` : '';
                
                let resolvedUrl = '';
                const isIp = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(hostName);
                
                if (hostName === 'localhost' || hostName === '127.0.0.1') {
                    resolvedUrl = `${req.protocol}://p-${project.id}.localhost${hostPort}`;
                } else if (isIp) {
                    resolvedUrl = `${req.protocol}://p-${project.id}.${hostName}.nip.io${hostPort}`;
                } else {
                    resolvedUrl = `${req.protocol}://p-${project.id}.${hostName}${hostPort}`;
                }
                
                runtime.logger.info(`[Launch] Dynamic URL generated for project ${project.id}: "${resolvedUrl}"`);

                // Generate project-specific JWT
                let projectPermissions = [];
                let projectGroups = [];
                if (actor.userType !== 'project' && (actor.orgType === 'provider' || actor.userType === 'platform')) {
                    // Organization admin or provider gets full access to all projects they can see
                    projectPermissions = ['xcada:view', 'xcada:operate', 'xcada:design', 'xcada:controls', 'project:manage_users'];
                    projectGroups = [-1]; // Admin
                } else {
                    const pu = await prisma.projectUser.findFirst({
                        where: { projectId: project.id, userId: actor.userId },
                        include: {
                            group: {
                                include: {
                                    GroupPermissions: { include: { GroupPermission: true } },
                                    modulePermissions: { include: { module: true, permission: true } }
                                }
                            }
                        }
                    });
                    if (pu) {
                        if (pu.group) {
                            projectGroups = [pu.group.un || pu.groupId];
                        }
                        if (pu.permissions) {
                            try {
                                projectPermissions = JSON.parse(pu.permissions);
                            } catch(e) {
                                runtime.logger.error(`Failed to parse custom permissions for user ${actor.userId} in project ${project.id}`);
                            }
                        } else if (pu.group) {
                            const groupModulePermissions = (pu.group.modulePermissions || []).map(mp => (mp.module && mp.permission) ? `${mp.module.name}:${mp.permission.name}` : null).filter(Boolean);
                            projectPermissions = [...new Set([...groupModulePermissions])];
                        }
                    }
                }

                const fullUser = await prisma.user.findUnique({ where: { id: actor.userId } });
                const projectToken = jwtService.createToken({
                    id: actor.userId,
                    username: fullUser.username,
                    groups: projectGroups,
                    permissions: projectPermissions,
                    orgId: project.orgId,
                    orgType: actor.orgType,
                    userType: actor.userType,
                    hasActiveSubscription: actor.hasActiveSubscription
                });
                
                // Return full projectUserJson for SSO compatibility
                const projectUserJson = {
                    token: projectToken,
                    id: fullUser.id,
                    username: fullUser.username,
                    email: fullUser.email,
                    info: fullUser.info,
                    groups: projectGroups,
                    permissions: projectPermissions,
                    orgType: actor.orgType
                };

                res.json({success: true, status: 'started', port: result.port, url: resolvedUrl, projectUserJson});
            } catch (err) {
                runtime.logger.error(`POST /api/projects/${req.params.id}/launch error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'launch_error', message: err.message });
            }
        });

        /**
         * POST /api/projects/:id/stop
         * Stop project docker container
         */
        app.post('/:id/stop', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                await projectsService.getProjectById(req.params.id, actor);
                await fuxaLifecycleService.stopProject(req.params.id);
                res.json({ success: true, status: 'stopped' });
            } catch (err) {
                runtime.logger.error(`POST /api/projects/${req.params.id}/stop error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'stop_error', message: err.message });
            }
        });

        /**
         * POST /api/projects/:id/update-container
         * Update project docker container to the latest image
         */
        app.post('/:id/update-container', secureFnc, async (req, res) => {
            try {
                const actor = await resolveUserContext(req);
                const project = await projectsService.getProjectById(req.params.id, actor);
                const limits = { memoryMB: 512, maxTags: project.maxTags, maxDevices: project.maxDevices, maxViews: project.maxViews }; 
                
                await fuxaLimitService.updateLimits(project.orgId, project.id, limits);

                const result = await fuxaLifecycleService.updateProject(project.orgId, project.id, limits);
                
                res.json({ success: true, status: 'updated', port: result.port });
            } catch (err) {
                runtime.logger.error(`POST /api/projects/${req.params.id}/update-container error: ${err.message}`);
                res.status(err.statusCode || 400).json({ error: 'update_container_error', message: err.message });
            }
        });

        return app;
    }
};
