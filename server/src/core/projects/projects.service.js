/**
 * Platform Core - Projects Service
 * Handles platform-level project lifecycle, ownership, and runtime DB provisioning
 */

'use strict';

const fs = require('fs');
const path = require('path');
const rbacManager = require('../rbac/rbac.service');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const orgSubsService = require('../orgSubscriptions/orgSubscriptions.service');

const RUNTIME_DATA_ROOT = path.resolve(__dirname, '../../../../runtime-data');

class ProjectsService {
    /**
     * Create a new project with subscription enforcement and DB provisioning
     */
    async createProject(data, actor) {
        let { name, maxTags = 0, maxDevices = 0, maxViews } = data;
        const { orgId, userId, orgType } = actor;
        maxViews = maxViews !== undefined ? parseInt(maxViews, 10) : 2;

        // 1. Force Organizational Scoping: Always use actor's orgId
        const targetOrgId = orgId;

        // 2. Limit Enforcement
        let sub = null;
        if (orgType !== 'provider') {
            // Providers are exempt from subscription and resource checks

            // Validate Subscription
            sub = await orgSubsService.getSubscriptionForOrg(targetOrgId);
            if (!sub) {
                const error = new Error('No active subscription found for your organization.');
                error.statusCode = 403;
                throw error;
            }

            // Enforce Project Limits
            const limit = sub.assignedMaxProjects !== null ? sub.assignedMaxProjects : sub.plan.maxProjects;
            if (sub.usedProjects >= limit) {
                const error = new Error('Project limit reached for your current subscription.');
                error.statusCode = 400;
                throw error;
            }

            // Verify if enough tags, devices, and views are available at org level
            const allProjects = await prisma.project.findMany({ where: { orgId: targetOrgId } });
            const totalAllocatedTags = allProjects.reduce((sum, p) => sum + (p.maxTags || 0), 0);
            const totalAllocatedDevices = allProjects.reduce((sum, p) => sum + (p.maxDevices || 0), 0);
            const totalAllocatedViews = allProjects.reduce((sum, p) => sum + (p.maxViews || 0), 0);

            const assignedMaxTags = sub.assignedMaxTags !== null ? sub.assignedMaxTags : (sub.plan.maxTags || 0);
            const assignedMaxDevices = sub.assignedMaxDevices !== null ? sub.assignedMaxDevices : (sub.plan.maxDevices || 0);
            const assignedMaxViews = sub.assignedMaxViews !== null ? sub.assignedMaxViews : (sub.plan.maxViews || 0);

            const remainingTags = assignedMaxTags - totalAllocatedTags;
            const remainingDevices = assignedMaxDevices - totalAllocatedDevices;
            const remainingViews = assignedMaxViews - totalAllocatedViews;

            if (maxTags > remainingTags) {
                const error = new Error(`Exceeds available tags. Organization has ${remainingTags} tags remaining.`);
                error.statusCode = 400;
                throw error;
            }

            if (maxDevices > remainingDevices) {
                const error = new Error(`Exceeds available devices. Organization has ${remainingDevices} devices remaining.`);
                error.statusCode = 400;
                throw error;
            }

            if (maxViews > remainingViews) {
                const error = new Error(`Exceeds available views. Organization has ${remainingViews} views remaining.`);
                error.statusCode = 400;
                throw error;
            }
        }

        let project;
        let createdFiles = [];

        try {
            // 3. Create Project row and mappings inside a transaction (Prisma pseudo-transaction for mapping)
            // We use a manual sequence to handle the file system rollback
            project = await prisma.project.create({
                data: {
                    name,
                    orgId: targetOrgId,
                    createdBy: userId,
                    status: 'active',
                    maxTags: parseInt(maxTags, 10),
                    maxDevices: parseInt(maxDevices, 10),
                    maxViews: parseInt(maxViews, 10)
                }
            });

            // Assign creator as admin automatically
            // Find an Admin group or create a default 'Administrators' group mapping for this project
            const defaultRole = await prisma.group.findFirst({ where: { name: 'Administrators' } });
            if (defaultRole) {
                await prisma.projectUser.create({
                    data: {
                        projectId: project.id,
                        userId: userId,
                        groupId: defaultRole.id
                    }
                });
            }

            // 4. Provision Runtime DBs
            const projectDir = path.join(RUNTIME_DATA_ROOT, `org-${targetOrgId}`, `project-${project.id}`);
            const dbDir = path.join(projectDir, 'db');
            if (!fs.existsSync(dbDir)) {
                fs.mkdirSync(dbDir, { recursive: true });
            }

            const dbTypes = ['project', 'alarms', 'users', 'notifications'];
            const mappings = [];

            for (const type of dbTypes) {
                const dbPath = path.join(dbDir, `${type}.db`);
                // Create empty files (or we could copy a template in the future)
                fs.writeFileSync(dbPath, '');
                createdFiles.push(dbPath);

                mappings.push({
                    projectId: project.id,
                    dbType: type,
                    dbPath: dbPath
                });
            }

            // 5. Record mappings in Platform DB
            await prisma.projectDatabase.createMany({
                data: mappings
            });

            // 6. Increment Subscription usage (if applicable)
            if (sub) {
                await prisma.orgSubscription.update({
                    where: { id: sub.id },
                    data: {
                        usedProjects: { increment: 1 },
                        usedTags: { increment: parseInt(maxTags, 10) },
                        usedDevices: { increment: parseInt(maxDevices, 10) },
                        usedViews: { increment: parseInt(maxViews, 10) }
                    }
                });
            }

            return {
                ...project,
                databases: mappings.reduce((acc, m) => {
                    acc[m.dbType] = m.dbPath;
                    return acc;
                }, {})
            };

        } catch (err) {
            // ROLLBACK LOGIC
            console.error('Project Provisioning Failed. Rolling back...', err);

            // Cleanup Files
            for (const file of createdFiles) {
                try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (e) { }
            }

            // Cleanup Project Row (mappings are handled by DB or if createMany failed)
            if (project) {
                try {
                    await prisma.projectDatabase.deleteMany({ where: { projectId: project.id } });
                    await prisma.project.delete({ where: { id: project.id } });
                } catch (e) { }
            }

            throw err;
        }
    }

    /**
     * List projects scoped by actor
     */
    async listProjects(actor) {
        if (actor.userType === 'project') {
            const userProjects = await prisma.projectUser.findMany({
                where: { userId: actor.userId },
                include: { project: { include: { databases: true } } }
            });
            return userProjects.map(pu => pu.project);
        }
        if (actor.orgType === 'provider') {
            return await prisma.project.findMany({
                include: { databases: true }
            });
        }
        if (actor.orgType === 'broker') {
            return await prisma.project.findMany({
                where: {
                    OR: [
                        { orgId: actor.orgId },
                        { organization: { parentOrgId: actor.orgId } }
                    ]
                },
                include: { databases: true }
            });
        }
        return await prisma.project.findMany({
            where: { orgId: actor.orgId },
            include: { databases: true }
        });
    }

    /**
     * Get project by ID with ownership enforcement
     */
    async getProjectById(id, actor) {
        const project = await prisma.project.findUnique({
            where: { id },
            include: { databases: true }
        });

        if (!project) {
            const error = new Error('Project not found.');
            error.statusCode = 404;
            throw error;
        }

        // Enforce org boundary based on role
        if (actor.orgType !== 'provider' && project.orgId !== actor.orgId) {
            if (actor.orgType === 'broker') {
                const targetOrg = await prisma.organization.findUnique({
                    where: { id: project.orgId }
                });
                if (!targetOrg || targetOrg.parentOrgId !== actor.orgId) {
                    const error = new Error('Access denied to this project.');
                    error.statusCode = 403;
                    throw error;
                }
            } else {
                const error = new Error('Access denied to this project.');
                error.statusCode = 403;
                throw error;
            }
        }

        if (actor.userType === 'project') {
            const isAssigned = await prisma.projectUser.findFirst({
                where: { projectId: id, userId: actor.userId }
            });
            if (!isAssigned) {
                const error = new Error('Access denied to this project.');
                error.statusCode = 403;
                throw error;
            }
        }

        return project;
    }

    /**
     * Delete project and cleanup resources
     */
    async deleteProject(id, actor) {
        const project = await this.getProjectById(id, actor);

        // 1. Cleanup Filesystem
        for (const db of project.databases) {
            try { if (fs.existsSync(db.dbPath)) fs.unlinkSync(db.dbPath); } catch (e) { }
        }

        const projectDir = path.join(RUNTIME_DATA_ROOT, `org-${project.orgId}`, `project-${project.id}`);
        try { if (fs.existsSync(projectDir)) fs.rmdirSync(projectDir); } catch (e) { }

        // 2. Cleanup Database
        await prisma.projectDatabase.deleteMany({ where: { projectId: id } });
        
        // Find users mapped to this project before deleting the mappings
        const projectUsersToCleanup = await prisma.projectUser.findMany({ where: { projectId: id } });
        
        await prisma.projectUser.deleteMany({ where: { projectId: id } });
        await prisma.project.delete({ where: { id } });

        // Cleanup orphaned project users
        for (const pu of projectUsersToCleanup) {
            const user = await prisma.user.findUnique({ where: { id: pu.userId } });
            if (user && user.userType === 'project') {
                const otherMappings = await prisma.projectUser.count({ where: { userId: user.id } });
                if (otherMappings === 0) {
                    await prisma.user.delete({ where: { id: user.id } });
                }
            }
        }

        // 3. Decrement usage
        const sub = await orgSubsService.getSubscriptionForOrg(project.orgId);
        if (sub) {
            await prisma.orgSubscription.update({
                where: { id: sub.id },
                data: {
                    usedProjects: { decrement: 1 },
                    usedTags: { decrement: project.maxTags || 0 },
                    usedDevices: { decrement: project.maxDevices || 0 },
                    usedViews: { decrement: project.maxViews || 0 }
                }
            });
        }

        return { success: true };
    }

    /**
     * Update project limits and details
     */
    async updateProject(id, data, actor) {
        const project = await this.getProjectById(id, actor);
        const { name, maxTags, maxDevices, maxViews } = data;

        // If limits are being updated, check against org limits (exempt providers)
        if (actor.orgType !== 'provider' && (maxTags !== undefined || maxDevices !== undefined || maxViews !== undefined)) {
            const sub = await orgSubsService.getSubscriptionForOrg(project.orgId);
            if (!sub) {
                const error = new Error('No active subscription found for your organization.');
                error.statusCode = 403;
                throw error;
            }

            const allProjects = await prisma.project.findMany({ where: { orgId: project.orgId, id: { not: id } } });
            const totalAllocatedTags = allProjects.reduce((sum, p) => sum + (p.maxTags || 0), 0);
            const totalAllocatedDevices = allProjects.reduce((sum, p) => sum + (p.maxDevices || 0), 0);
            const totalAllocatedViews = allProjects.reduce((sum, p) => sum + (p.maxViews || 0), 0);

            const assignedMaxTags = sub.assignedMaxTags !== null ? sub.assignedMaxTags : (sub.plan.maxTags || 0);
            const assignedMaxDevices = sub.assignedMaxDevices !== null ? sub.assignedMaxDevices : (sub.plan.maxDevices || 0);
            const assignedMaxViews = sub.assignedMaxViews !== null ? sub.assignedMaxViews : (sub.plan.maxViews || 0);

            const remainingTags = assignedMaxTags - totalAllocatedTags;
            const remainingDevices = assignedMaxDevices - totalAllocatedDevices;
            const remainingViews = assignedMaxViews - totalAllocatedViews;

            if (maxTags !== undefined && maxTags > remainingTags) {
                const error = new Error(`Exceeds available tags. Organization has ${remainingTags} tags remaining.`);
                error.statusCode = 400;
                throw error;
            }

            if (maxDevices !== undefined && maxDevices > remainingDevices) {
                const error = new Error(`Exceeds available devices. Organization has ${remainingDevices} devices remaining.`);
                error.statusCode = 400;
                throw error;
            }

            if (maxViews !== undefined && maxViews > remainingViews) {
                const error = new Error(`Exceeds available views. Organization has ${remainingViews} views remaining.`);
                error.statusCode = 400;
                throw error;
            }
        }

        const updateData = {};
        if (name !== undefined) updateData.name = name;
        if (maxTags !== undefined) updateData.maxTags = parseInt(maxTags, 10);
        if (maxDevices !== undefined) updateData.maxDevices = parseInt(maxDevices, 10);
        if (maxViews !== undefined) updateData.maxViews = parseInt(maxViews, 10);

        return await prisma.$transaction(async (tx) => {
            const updated = await tx.project.update({
                where: { id },
                data: updateData,
                include: { databases: true }
            });

            // Update subscription counters if tags/devices/views changed
            if (maxTags !== undefined || maxDevices !== undefined || maxViews !== undefined) {
                const sub = await orgSubsService.getSubscriptionForOrg(project.orgId, tx);
                if (sub) {
                    const tagDelta = (parseInt(maxTags, 10) || 0) - (project.maxTags || 0);
                    const devDelta = (parseInt(maxDevices, 10) || 0) - (project.maxDevices || 0);
                    const viewDelta = (parseInt(maxViews, 10) || 0) - (project.maxViews || 0);

                    if (tagDelta !== 0 || devDelta !== 0 || viewDelta !== 0) {
                        await tx.orgSubscription.update({
                            where: { id: sub.id },
                            data: {
                                usedTags: { increment: tagDelta },
                                usedDevices: { increment: devDelta },
                                usedViews: { increment: viewDelta }
                            }
                        });
                    }
                }
            }
            return updated;
        });
    }

    /**
     * Get users for a project
     */
    async getProjectUsers(projectId, actor) {
        await this.getProjectById(projectId, actor); // enforce access

        return await prisma.projectUser.findMany({
            where: { projectId },
            include: {
                user: { select: { id: true, username: true, email: true, fullName: true, status: true } },
                group: true
            }
        });
    }

    /**
     * Add or update a user role in a project
     */
    async addProjectUser(projectId, data, actor) {
        const project = await this.getProjectById(projectId, actor); // enforce access

        const { userId, email, username, password, fullName, groupId, permissions } = data;
        let targetUserId = userId;

        if (!targetUserId && password && (email || username)) {
            const bcrypt = require('bcryptjs');
            const targetUsername = username || email;
            const existingUser = await prisma.user.findUnique({ where: { username: targetUsername } });

            if (existingUser) {
                const error = new Error('Username or email already exists.');
                error.statusCode = 400;
                throw error;
            }

            const newUser = await prisma.user.create({
                data: {
                    username: targetUsername,
                    email: email || undefined,
                    fullName: fullName || '',
                    password: bcrypt.hashSync(password, 10),
                    userType: 'project',
                    orgId: project.orgId,
                    status: 'active'
                }
            });
            targetUserId = newUser.id;
        } else if (!targetUserId && email) {
            const user = await prisma.user.findUnique({ where: { email } });
            if (!user) {
                const error = new Error('User not found. Please provide a password to create a new user, or invite them to the organization first.');
                error.statusCode = 404;
                throw error;
            }
            targetUserId = user.id;
        }

        if (!targetUserId) {
            const error = new Error('User ID, Email, or Username is required.');
            error.statusCode = 400;
            throw error;
        }

        const customPermissions = permissions && Array.isArray(permissions) ? JSON.stringify(permissions) : null;

        return await prisma.projectUser.upsert({
            where: {
                projectId_userId: { projectId, userId: targetUserId }
            },
            update: { 
                groupId: groupId ? parseInt(groupId, 10) : null,
                permissions: customPermissions 
            },
            create: {
                projectId,
                userId: targetUserId,
                groupId: groupId ? parseInt(groupId, 10) : null,
                permissions: customPermissions
            },
            include: {
                user: { select: { id: true, username: true, email: true, fullName: true, status: true } },
                group: true
            }
        });
    }

    /**
     * Remove a user from a project
     */
    async removeProjectUser(projectId, userId, actor) {
        await this.getProjectById(projectId, actor); // enforce access

        await prisma.projectUser.delete({
            where: {
                projectId_userId: { projectId, userId: parseInt(userId, 10) }
            }
        });

        return { success: true };
    }
}

module.exports = new ProjectsService();
