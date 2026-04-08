/**
 * Platform Core - Project Middleware
 * Secures access to projects by verifying organization ownership
 */

'use strict';

const projectsService = require('./projects.service');

module.exports = {
    /**
     * Middleware to verify project ownership and load project context
     * Supported formats: 
     * - URL Param: :id or :projectId
     * - Body: project_id
     */
    verifyProjectOwner: async function (req, res, next) {
        try {
            const projectId = req.params.id || req.params.projectId || req.body.project_id;

            if (!projectId) {
                return res.status(400).json({ error: 'missing_id', message: 'Project ID is required.' });
            }

            const actor = {
                orgId: req.userOrgId,
                orgType: req.userOrgType
            };

            const project = await projectsService.getProjectById(projectId, actor);

            // Attach project context
            req.project = project;
            next();

        } catch (err) {
            const status = err.statusCode || 403;
            res.status(status).json({ error: 'access_denied', message: err.message });
        }
    }
};
