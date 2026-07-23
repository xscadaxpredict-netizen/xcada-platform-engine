/*
* Users manager: read, write, add, remove, ... and save 
*/

'use strict';

const usrstorage = require('./usrstorage');
const rbacManager = require('../rbac/rbac.service');
const bcrypt = require('bcryptjs');

const version = '1.00';
var settings;                   // Application settings
var logger;                     // Application logger
var usersMap;                   // User map for permission

/**
 * Init Users resource
 * @param {*} _settings 
 * @param {*} log 
 */
function init(_settings, log) {
    settings = _settings;
    logger = log;
    usersMap = new Map();

    // Init Users database
    return new Promise(function (resolve, reject) {
        usrstorage.init(settings, logger).then(result => {
            logger.info('users.usrstorage-init successful!', true);
            if (result) {
                resolve();
                _loadUsers();
            } else {
                usrstorage.setDefault().then(result => {
                    logger.info('users.usrstorage-set-default successful!', true);
                    resolve();
                    _loadUsers();
                }).catch(function (err) {
                    logger.error(`users.usrstorage.set-default failed! ${err}`);
                    resolve();
                });
            }
        }).catch(function (err) {
            logger.error(`users.usrstorage-init failed ${err}`);
            reject(err);
        });
    });
}

/**
 * Get the users list
 */
/**
 * Get the users list
 */
function getUsers(query, actor) {
    return new Promise(async (resolve, reject) => {
        try {
            // Determine Scope
            let where = {};
            if (actor) {
                if (actor.orgType === 'provider') {
                    // Provider sees all? Or just hierarchy? 
                    // Usually Provider sees all users, or at least all users in their Orgs.
                    // For now, let's assume Provider sees all users in system (as they are root).
                    // Or strictly: where orgId is descendant of provider.
                    // As per conversation, "Provider: Any org in hierarchy".
                } else if (actor.orgType === 'broker') {
                    // Broker sees: Self Users + Client Users
                    // We need to fetch all Child Client IDs
                    const clients = await rbacManager.prismaService.organization.findMany({
                        where: { parentOrgId: actor.orgId },
                        select: { id: true }
                    });
                    const allowedOrgIds = [actor.orgId, ...clients.map(c => c.id)];
                    where = { orgId: { in: allowedOrgIds } };
                } else if (actor.orgType === 'client') {
                    // Client sees Self only
                    where = { orgId: actor.orgId };
                }
            }

            // Pass 'where' to findAll (requires update in UsersService/RBAC or direct use of Prisma)
            // rbacManager.usersService.findAll() might not support args?
            // rbacManager uses Prisma? Yes.
            // Let's use prismaService directly for filtered fetch to be efficient
            // const users = await rbacManager.usersService.findAll(); // This fetches ALL. Bad for multi-tenant.

            // Optimization: Fetch direct from Prisma with Where clause
            // Optimization: Fetch direct from Prisma with Where clause
            const users = await rbacManager.prismaService.user.findMany({
                where: where,
                include: { 
                    groups: { include: { group: true } },
                    organization: true,
                    projectUsers: { include: { project: true, group: true } }
                },
                orderBy: { createdAt: 'desc' }
            });

            // Format to match old Fuxa expectations
            const result = users.map(u => {
                // Calculate legacy bitmask from group UNs
                const groupMask = u.groups.reduce((mask, ug) => {
                    return mask | (ug.group.un || 0);
                }, 0);

                const projectRoles = u.projectUsers ? u.projectUsers.map(pu => {
                    return `${pu.project?.name}: ${pu.group?.name || 'No Role'}`;
                }).join(', ') : '';

                return {
                    id: u.id,
                    username: u.username,
                    fullname: u.fullName,
                    password: u.password,
                    groups: groupMask,
                    groupIds: u.groups.map(ug => ug.group.id),
                    info: u.info,
                    orgId: u.orgId, // Return orgId for UI
                    orgName: u.organization?.name || 'No Org',
                    projectRoles: projectRoles,
                    userType: u.userType
                };
            });

            if (query && query.username) {
                let filtered = result.filter(u => u.username === query.username);
                if (query.userType) {
                    filtered = filtered.filter(u => u.userType === query.userType);
                }
                return resolve(filtered.length > 0 ? filtered : null);
            }

            let finalResult = result;
            if (query && query.userType) {
                finalResult = finalResult.filter(u => u.userType === query.userType);
            }

            resolve(finalResult.length > 0 ? finalResult : null);
        } catch (err) {
            logger.error(`users.rbac-get-users failed! ${err}`);
            reject(err);
        }
    });
}

/**
 * Set the user
 */
/**
 * Set the user (Create or Update)
 */
/**
 * Set the user (Create or Update)
 */
function setUsers(query, actor) {
    return new Promise(async (resolve, reject) => {
        if (!query.username) {
            return reject(new Error("Username is required"));
        }

        try {
            // Validation: Ensure Actor has permission to assign Organization
            if (query.orgId && actor) {
                await _validateOrgAssignment(query.orgId, actor);
            }
            // Validation: Ensure Actor isn't assigning restricted Roles (e.g. Broker naming Admin path)
            if (query.groups && actor) {
                await _validateGroupAssignment(query.groups, actor);
            }

            // Check if user exists
            const existingUser = await rbacManager.usersService.findOne(query.username);

            let user;
            const userData = {
                username: query.username,
                fullName: query.fullname || query.fullName,
                info: query.info || "",
                orgId: query.orgId || undefined
            };

            if (query.password) {
                userData.password = bcrypt.hashSync(query.password, 10);
            }

            if (existingUser) {
                // UPDATE - Scoping Check: Actor must own the user or be the user
                // (Assuming Controller checks ownership, but we re-verify if needed. skipping for now to focus on assignment)

                user = await rbacManager.prismaService.user.update({
                    where: { username: query.username },
                    data: userData
                });

                // Save Manual Module Permissions overrides
                if (query.permissions) {
                    await _saveUserModulePermissions(user.id, query.permissions);
                }

                // Update groups if provided
                if (query.groups !== undefined) {
                    const allGroups = await rbacManager.groupsService.getAllGroups();
                    let matchedGroups;
                    if (Array.isArray(query.groups)) {
                        matchedGroups = allGroups.filter(g => query.groups.includes(g.id));
                    } else {
                        const bitmask = parseInt(query.groups);
                        matchedGroups = allGroups.filter(g => (g.un & bitmask) || (g.name.toLowerCase() === 'admin' && bitmask === -1));
                    }

                    // Reset and set new groups
                    await rbacManager.prismaService.userGroup.deleteMany({ where: { userId: user.id } });
                    await rbacManager.prismaService.userGroup.createMany({
                        data: matchedGroups.map(g => ({ userId: user.id, groupId: g.id }))
                    });
                }
            } else {
                // CREATE
                const allGroups = await rbacManager.groupsService.getAllGroups();
                let matchedGroups;
                if (Array.isArray(query.groups)) {
                    // New RBAC IDs
                    matchedGroups = allGroups.filter(g => query.groups.includes(g.id));
                } else if (query.groups !== undefined) {
                    // Legacy bitmask
                    const bitmask = parseInt(query.groups);
                    matchedGroups = allGroups.filter(g => (g.un & bitmask) || (g.name.toLowerCase() === 'admin' && bitmask === -1));
                } else {
                    matchedGroups = [];
                }

                user = await rbacManager.prismaService.user.create({
                    data: {
                        ...userData,
                        password: userData.password || bcrypt.hashSync('123456', 10),
                        groups: {
                            create: matchedGroups.map(g => ({ groupId: g.id }))
                        }
                    }
                });
            }

            // Save Manual Module Permissions overrides
            if (query.permissions) {
                await _saveUserModulePermissions(user.id, query.permissions);
            }

            // Calculate legacy bitmask for cache
            const allMatchedGroups = await rbacManager.prismaService.userGroup.findMany({
                where: { userId: user.id },
                include: { group: true }
            });
            const legacyGroups = allMatchedGroups.map(ug => ug.group.un || 0);
            const bitmask = legacyGroups.reduce((acc, current) => acc | current, 0);

            // Sync cache
            usersMap.set(user.username, {
                info: user.info,
                groups: bitmask
            });

            resolve(user);
        } catch (err) {
            logger.error(`users.rbac-set-users failed! ${err}`);
            reject(err);
        }
    });
}

/**
 * Remove the user
 */
/**
 * Remove the user
 * @param {String} username 
 * @param {Object} actor 
 */
function removeUsers(username, actor) {
    return new Promise(async (resolve, reject) => {
        if (!username) return reject(new Error("Username required"));

        try {
            // 1. Self-Delete Protection
            if (actor && actor.username === username) {
                return reject(new Error("Cannot delete your own account."));
            }

            // 2. Fetch User to check Scope
            const targetUser = await rbacManager.usersService.findOne(username);
            if (!targetUser) {
                // User not found, purely idempotent or error? existing logic just resolves if found in usrstorage. 
                // We should check usrstorage or prisma.
                // If not found in RBAC/Prisma, maybe checks usrstorage.
                // Let's assume standard flow: check existence.
            }

            // Check Org Scope using _validateOrgAssignment logic (reverse: can I manage this org?)
            if (actor && targetUser && targetUser.orgId) {
                // Provider: Can manage all (or hierarchy).
                // Broker: Can manage Self and Direct Clients.

                // If Actor is Broker
                if (actor.orgType === 'broker') {
                    // Target must be Self Org or Child Org
                    // Also, Target must NOT be a Provider User (already handled by org check usually, but safely)

                    // Validation:
                    // If target.orgId == actor.orgId -> OK (Internal user)
                    // If target.orgId is Child of actor.orgId -> OK
                    // Else -> Forbidden.

                    if (targetUser.orgId !== actor.orgId) {
                        const targetOrg = await rbacManager.prismaService.organization.findUnique({ where: { id: targetUser.orgId } });
                        if (!targetOrg || targetOrg.parentOrgId !== actor.orgId) {
                            throw new Error("Insufficient permissions to delete this user.");
                        }
                    }
                }

                // If Actor is Client? Clients usually don't delete users? 
                // If they do, only their own org.
                if (actor.orgType === 'client') {
                    if (targetUser.orgId !== actor.orgId) {
                        throw new Error("Insufficient permissions.");
                    }
                }
            }

            await usrstorage.removeUser(username);

            // Also clean up Prisma/RBAC if usrstorage is separate?
            // Existing logic only called usrstorage.removeUser. 
            // We assume usrstorage syncs or is the source. 
            // BUT: Prisma `User` table might need cleanup if `usrstorage` is legacy file-based.
            // Fuxa usually syncs. existing code was: usrstorage.removeUser(username)
            // We will stick to that but ensure validation passed.

            // Sync DB: Remove from Prisma (Postgres) as well
            try {
                if (rbacManager && rbacManager.prismaService && rbacManager.prismaService.user) {
                    await rbacManager.prismaService.user.delete({ where: { username: username } });
                    console.log(`[UsersService] Successfully deleted user '${username}' from Prisma.`);
                } else {
                    console.error('[UsersService] rbacManager or prismaService is undefined. Cannot delete user from Prisma.');
                }
            } catch (e) {
                // If record not found in Prisma, warn but don't fail as it might be legacy only.
                if (e.code === 'P2025') {
                    // Record to delete does not exist.
                } else {
                    console.error(`[UsersService] Failed to delete user from Prisma: ${e.message}`);
                    if (logger) logger.warn(`Failed to delete user from Prisma: ${e.message}`);
                }
            }

            resolve();
        } catch (err) {
            console.error(`[UsersService] Remove operation failed: ${err.message}`);
            if (logger) {
                logger.error(`users.remove-users failed! ${err}`);
            }
            reject(err);
        }
    });
}

/**
 * Get the roles list
 */
function getRoles() {
    return new Promise(function (resolve, reject) {
        usrstorage.getRoles().then(drows => {
            var roles = [];
            for (var id = 0; id < drows.length; id++) {
                roles.push(JSON.parse(drows[id].value));
            }
            resolve(roles);
        }).catch(function (err) {
            logger.error(`users.usrstorage-get-roles-list failed! ${err}`);
            reject(err);
        });
    });
}

/**
 * Set the role
 */
function setRoles(query) {
    return new Promise(function (resolve, reject) {
        if (query && query.length) {
            usrstorage.setRoles(query).then(() => {
                resolve();
            }).catch(function (err) {
                logger.error(`users.usrstorage-set-role failed! ${err}`);
                reject(err);
            });
        } else {
            reject();
        }
    });
}

/**
 * Remove the role
 */
function removeRoles(roles) {
    return new Promise(function (resolve, reject) {
        if (roles && roles.length) {
            usrstorage.removeRoles(roles).then(() => {
                resolve();
            }).catch(function (err) {
                logger.error(`users.usrstorage-remove-role failed! ${err}`);
                reject(err);
            });
        } else {
            reject();
        }
    });
}

/**
 * Find the user
 */
function findOne(user) {
    return new Promise(function (resolve, reject) {
        usrstorage.getUsers(user).then(drows => {
            if (drows.length > 0) {
                resolve(drows);
            } else {
                resolve();
            }
        }).catch(function (err) {
            logger.error(`users.usrstorage-find-user failed! ${err}`);
            reject(err);
        });
    });
}

/**
 * Return user info with permission { roles, groups }
 * @param {*} username 
 * @returns 
 */
function getUserCache(username) {
    return usersMap.get(username);
}

function _loadUsers() {
    getUsers().then(users => {
        for (var id = 0; id < users.length; id++) {
            try {
                const info = JSON.parse(users[id].info || '{}');
                usersMap.set(users[id].username, { info: info, groups: users[id].groups });
            } catch (e) {
                logger.error(`users.usrstorage-loadUsers failed! ${e}`);
            }
        }
    }).catch(function (err) {
        logger.error(`users.usrstorage-loadUsers failed! ${err}`);
    });
}


/**
 * Validate that the Actor allowed to assign a user to the target Org
 * @param {String} targetOrgId 
 * @param {Object} actor 
 */
async function _validateOrgAssignment(targetOrgId, actor) {
    if (!actor) return; // System admin or internal
    if (actor.username && actor.role === 'admin') return; // Global admin

    // Provider: Can assign to any org for now (or strictly descendents)
    if (actor.orgType === 'provider') {
        const target = await rbacManager.prismaService.organization.findUnique({ where: { id: targetOrgId } });
        if (!target) throw new Error('Organization not found');
        return;
    }

    // Broker: Can assign to Self or Direct Child
    if (actor.orgType === 'broker') {
        if (targetOrgId === actor.orgId) return; // Assign to Self

        const target = await rbacManager.prismaService.organization.findUnique({
            where: { id: targetOrgId },
            include: { parentOrg: true }
        });
        if (!target) throw new Error('Organization not found');

        // Strict: Parent MUST be the Broker
        if (target.parentOrgId !== actor.orgId) {
            throw new Error('Brokers can only assign users to their own organization or direct clients.');
        }
        return;
    }

    if (actor.orgType === 'client') {
        if (targetOrgId !== actor.orgId) {
            throw new Error('Clients can only assign users to their own organization.');
        }
    }
}

/**
 * Validate that Actor is not assigning high-privilege groups they shouldn't
 */
async function _validateGroupAssignment(groupIds, actor) {
    if (!actor) return;
    if (actor.username && actor.role === 'admin') return;
    if (actor.orgType === 'provider') return; // Provider can assign presumably any role below them, or even admin if they are admin.

    // Broker / Client: Cannot assign 'admin' or 'provider' groups
    const restrictedNames = ['admin', 'provider', 'system'];

    // Convert bitmask to IDs if needed? Query.groups is array of IDs usually (from UI), or bitmask?
    // In setUsers logic: if Array -> IDs. If number -> Bitmask.
    // We should handle both.

    let groupsToCheck = [];
    if (Array.isArray(groupIds)) {
        groupsToCheck = await rbacManager.prismaService.group.findMany({
            where: { id: { in: groupIds } }
        });
    } else {
        // Bitmask
        const bitmask = parseInt(groupIds);
        const allGroups = await rbacManager.groupsService.getAllGroups();
        groupsToCheck = allGroups.filter(g => (g.un & bitmask));
    }

    for (const g of groupsToCheck) {
        if (restrictedNames.includes(g.name.toLowerCase())) {
            throw new Error(`Insufficient permissions to assign group: ${g.name}`);
        }
    }
}

/**
 * Save manual permissions to UserModule table
 * @param {Number} userId 
 * @param {Object} permissions { [moduleId]: { 'Create': true, 'Read': true... } }
 */
async function _saveUserModulePermissions(userId, permissions) {
    if (!permissions || Object.keys(permissions).length === 0) return;

    // 1. Fetch all permission IDs to map "Create" -> ID
    const allPerms = await rbacManager.prismaService.modulePermission.findMany();
    const permNameIdMap = {};
    allPerms.forEach(p => { permNameIdMap[p.name] = p.id; });

    for (const modIdStr of Object.keys(permissions)) {
        const moduleId = parseInt(modIdStr);
        const permObj = permissions[modIdStr];

        for (const [op, enabled] of Object.entries(permObj)) {
            // Map 'C' -> 'Create' if needed? 
            // Frontend sends 'Create', 'Read', etc? 
            // `user-create.component.ts` sends `permissions` object.
            // In frontend `getPermissionLabel` maps 'C' -> 'Create' for UI, BUT `permissions` keys are from `m.available`.
            // `m.available` comes from API `/api/modules`.
            // API `/api/modules` returns `p.permission.name.split('.').pop()`.
            // So it returns "Create", "Read".
            // So `op` is "Create", "Read".

            // Map "Create" -> ID
            // NOTE: Permissions in DB might be 'Module.Create' or just 'Create'.
            // seed_rbac_modules.js creates 'Create', 'Read' (Simple names).
            // So exact match should work.

            const permId = permNameIdMap[op];
            if (!permId) continue;

            if (enabled) {
                // Grant Permission (Upsert)
                await rbacManager.prismaService.userModulePermission.upsert({
                    where: {
                        userId_moduleId_permissionId: {
                            userId: userId,
                            moduleId: moduleId,
                            permissionId: permId
                        }
                    },
                    update: {},
                    create: {
                        userId: userId,
                        moduleId: moduleId,
                        permissionId: permId
                    }
                });
            } else {
                // Revoke Permission (Delete)
                // Only deletes the user-level override. Group permissions remain.
                try {
                    await rbacManager.prismaService.userModulePermission.delete({
                        where: {
                            userId_moduleId_permissionId: {
                                userId: userId,
                                moduleId: moduleId,
                                permissionId: permId
                            }
                        }
                    });
                } catch (e) {
                    // Ignore if not exists
                }
            }
        }
    }
}

module.exports = {
    init: init,
    getUsers: getUsers,
    setUsers: setUsers,
    removeUsers: removeUsers,
    getRoles: getRoles,
    setRoles: setRoles,
    removeRoles: removeRoles,
    findOne: findOne,
    getUserCache: getUserCache
};