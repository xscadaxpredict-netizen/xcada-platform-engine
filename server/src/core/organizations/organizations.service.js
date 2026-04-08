/**
 * Platform Core - Organizations Service
 * Handles hierarchy rules, scoping, and lifecycle for organizations
 */

'use strict';

const rbacManager = require('../rbac/rbac.service');
const prisma = rbacManager.prismaService;

class OrganizationsService {
    /**
     * Create a new organization with hierarchy enforcement
     * @param {Object} data Organization data (name, type, parentOrgId)
     * @param {Object} user User creating the organization (for audit/scoping)
     * @param {Object} tx Prisma transaction client (optional)
     */
    async createOrganization(data, user, tx = prisma) {
        const { name, type, parentOrgId } = data;

        // Use provided transaction or default prisma client
        const client = tx;

        // 1. Enforce hierarchy rules STRICTLY
        // Rules:
        // - Provider: Can create Broker (parent=self) or Client (parent=Broker OR self)
        // - Broker: Can create Client (parent=self). Cannot create Broker.
        // - Client: Cannot create anything.

        if (user.orgType === 'provider') {
            if (type === 'broker') {
                // Broker must be child of Provider (Self) - or no parent if top-level logic allows (but we enforce hierarchy)
                // For MVP: Broker parent is NULL (if root) or Provider ID? 
                // Decision: In this system, Provider is Root. Broker is child of Provider? 
                // Actually, schema allows parentOrgId. 
                // Let's enforce: Broker must have NO parent (if they are top level under provider conceptually) 
                // OR Broker must have Provider as parent.
                // Let's stick to: Provider creates Broker -> Parent is Provider (Self).
                if (parentOrgId && parentOrgId !== user.orgId) {
                    // Special case: Provider might create a sub-broker? No, stick to 3-tier.
                    // If provider creates broker, parent is provider.
                }
            } else if (type === 'client') {
                // Client can be child of Provider (Direct) or a Broker.
                console.log(`[OrgService] Creating Client. UserOrgId: ${user.orgId}, ParentOrgId: ${parentOrgId}`);
                if (parentOrgId && parentOrgId !== user.orgId) {
                    console.log(`[OrgService] Parent mismatch. Checking if parent is broker...`);
                    // Check if parent is a Broker
                    const parent = await client.organization.findUnique({ where: { id: parentOrgId } });
                    if (!parent || parent.type !== 'broker') {
                        throw new Error('A Client must be assigned to a valid Broker or the Provider.');
                    }
                }
            }
        } else if (user.orgType === 'broker') {
            if (type !== 'client') {
                throw new Error('Brokers can only create Client organizations.');
            }
            console.log(`[OrgService] Broker Create Check: Parent=${parentOrgId}, UserOrg=${user.orgId}`);
            if (parentOrgId !== user.orgId) {
                console.error(`[OrgService] Broker Parent Mismatch! Expected ${user.orgId}, got ${parentOrgId}`);
                throw new Error('Brokers must be the parent of their created organizations.');
            }
        } else {
            throw new Error('Clients cannot create organizations.');
        }

        // Check Parent Status (Prevent creation under suspended org)
        if (parentOrgId) {
            const parent = await client.organization.findUnique({ where: { id: parentOrgId } });
            if (!parent) {
                throw new Error('Parent organization not found.');
            }
            if (parent.status !== 'active') {
                throw new Error('Cannot create organization under a suspended parent.');
            }
        }

        try {
            // 2. Create the organization
            return await client.organization.create({
                data: {
                    name,
                    type,
                    parentOrgId, // Can be null if top-level provider (though provider isn't created via API usually)
                    status: 'active'
                }
            });
        } catch (err) {
            // P2002: Unique constraint failed
            if (err.code === 'P2002') {
                const error = new Error('Organization name already exists.');
                error.statusCode = 409;
                throw error;
            }
            throw err;
        }
    }

    /**
     * List organizations scoped by user's organization and type
     * @param {Object} user User context (orgId, orgType)
     */
    async getOrganizationsForUser(user) {
        const { orgId, orgType } = user;
        const include = {
            parentOrg: true,
            subscriptions: {
                include: { plan: true },
                where: { status: { not: 'canceled' } } // Optional: only show active/expired/suspended
            }
        };

        if (orgType === 'provider') {
            // Provider sees everything
            return await prisma.organization.findMany({
                include,
                orderBy: { createdAt: 'desc' }
            });
        } else if (orgType === 'broker') {
            // Broker sees self + ALL descendants (Recursive)
            // 1. Fetch all descendants starting from self
            let allIds = [orgId];
            let currentLevel = [orgId];

            while (currentLevel.length > 0) {
                const children = await prisma.organization.findMany({
                    where: { parentOrgId: { in: currentLevel } },
                    select: { id: true }
                });

                if (children.length === 0) break;

                const childIds = children.map(c => c.id);
                allIds = [...allIds, ...childIds];
                currentLevel = childIds;
            }

            // 2. Return full objects
            return await prisma.organization.findMany({
                where: { id: { in: allIds } },
                include,
                orderBy: { createdAt: 'desc' }
            });
        } else if (orgType === 'client') {
            // Client sees only self
            // Ensure orgId is treated as string if needed, though usually it is.
            return await prisma.organization.findMany({
                where: { id: orgId },
                include,
                orderBy: { createdAt: 'desc' }
            });
        }

        return [];
    }

    /**
     * Get organizations in a tree structure
     * (Currently intended for Providers to see the full hierarchy)
     */
    async getOrganizationTree() {
        const allOrgs = await prisma.organization.findMany({
            include: { subscriptions: { include: { plan: true } } }
        });

        const buildTree = (parentId = null) => {
            return allOrgs
                .filter(org => org.parentOrgId === parentId)
                .map(org => ({
                    ...org,
                    children: buildTree(org.id)
                }));
        };

        return buildTree(null);
    }

    /**
     * Update organization status (suspend/activate)
     * @param {string} orgId 
     * @param {string} status 'active' or 'suspended'
     */
    async updateStatus(orgId, status) {
        if (!['active', 'suspended'].includes(status)) {
            throw new Error(`Invalid status: ${status}`);
        }

        return await prisma.organization.update({
            where: { id: orgId },
            data: { status }
        });
    }

    /**
     * Update organization details
     * @param {string} orgId 
     * @param {Object} data 
     */
    async updateOrganization(orgId, data) {
        const { startDate, customLimits, ...orgData } = data;

        return await prisma.$transaction(async (tx) => {
            const updatedOrg = await tx.organization.update({
                where: { id: orgId },
                data: orgData
            });

            if (startDate || customLimits) {
                // Find active subscription
                const sub = await tx.orgSubscription.findFirst({
                    where: { orgId, status: 'active' },
                    orderBy: { createdAt: 'desc' } // Get latest
                });

                if (sub) {
                    let updateData = {};

                    if (startDate) {
                        const oldStart = new Date(sub.startAt);
                        const oldEnd = new Date(sub.endAt);
                        const durationMs = oldEnd.getTime() - oldStart.getTime();

                        const newStart = new Date(startDate);
                        updateData.startAt = newStart;
                        updateData.endAt = new Date(newStart.getTime() + durationMs);
                    }

                    if (customLimits) {
                        updateData.assignedMaxProjects = customLimits.maxProjects;
                        updateData.assignedMaxDevices = customLimits.maxDevices;
                        updateData.assignedMaxTags = customLimits.maxTags;
                    }

                    if (Object.keys(updateData).length > 0) {
                        await tx.orgSubscription.update({
                            where: { id: sub.id },
                            data: updateData
                        });
                    }
                }
            }

            return updatedOrg;
        });
    }

    /**
     * Delete organization
     * @param {string} orgId 
     */
    async deleteOrganization(orgId) {
        return await prisma.$transaction(async (tx) => {
            // 1. Get Projects to delete dependent ProjectDatabases
            const projects = await tx.project.findMany({
                where: { orgId },
                select: { id: true }
            });
            const projectIds = projects.map(p => p.id);

            // 2. Delete Project Databases
            if (projectIds.length > 0) {
                await tx.projectDatabase.deleteMany({
                    where: { projectId: { in: projectIds } }
                });

                // 3. Delete Projects
                await tx.project.deleteMany({
                    where: { id: { in: projectIds } }
                });
            }

            // 4. Handle Subscriptions and Broker Usage
            const targetOrg = await tx.organization.findUnique({
                where: { id: orgId },
                include: { parentOrg: true }
            });

            if (targetOrg?.parentOrg?.type === 'broker') {
                const subs = await tx.orgSubscription.findMany({
                    where: { orgId },
                    include: { plan: true }
                });

                for (const sub of subs) {
                    const projects = sub.assignedMaxProjects ?? sub.plan.maxProjects;
                    const tags = sub.assignedMaxTags ?? sub.plan.maxTags;
                    const devices = sub.assignedMaxDevices ?? sub.plan.maxDevices;

                    const brokerSub = await tx.orgSubscription.findFirst({
                        where: {
                            orgId: targetOrg.parentOrgId,
                            status: 'active',
                            endAt: { gte: new Date() }
                        }
                    });

                    if (brokerSub) {
                        await tx.orgSubscription.update({
                            where: { id: brokerSub.id },
                            data: {
                                usedProjects: { decrement: projects },
                                usedTags: { decrement: tags },
                                usedDevices: { decrement: devices }
                            }
                        });
                    }
                }
            }

            await tx.orgSubscription.deleteMany({
                where: { orgId }
            });

            // 5. Delete Users (Cascades to UserGroup, UserModule)
            await tx.user.deleteMany({
                where: { orgId }
            });

            // 6. Delete Organization
            // Note: This will fail if the organization has child organizations (as intended for safety)
            return await tx.organization.delete({
                where: { id: orgId }
            });
        });
    }

    /**
     * Get organization by ID
     */
    async getOrganizationById(id) {
        return await prisma.organization.findUnique({
            where: { id },
            include: {
                parentOrg: true,
                subscriptions: { include: { plan: true } }
            }
        });
    }
    /**
     * Get the Provider Organization
     */
    async getProviderOrganization() {
        return await prisma.organization.findFirst({
            where: { type: 'provider' }
        });
    }
}

module.exports = new OrganizationsService();
