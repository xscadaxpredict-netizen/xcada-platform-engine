/**
 * Platform Core - Authentication Controller
 * Handles user sign-in, authentication, and JWT issuance
 * Extracted from SCADA api/auth
 */

var express = require('express');
const bcrypt = require('bcryptjs');
const jwtService = require('./jwt.service');

// RBAC imports - Platform uses Prisma directly
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const orgSubscriptionsService = require('../orgSubscriptions/orgSubscriptions.service');

var secretCode;
var tokenExpiresIn;

module.exports = {
    init: function (_runtime, _secretCode, _tokenExpires) {
        console.log('[Auth] Init args:', { _secretCode, _tokenExpires, type1: typeof _secretCode, type2: typeof _tokenExpires });
        // Initialize from SCADA runtime (for backward compatibility)
        // In future, platform won't need runtime
        secretCode = _secretCode;
        tokenExpiresIn = _tokenExpires;

        // Initialize JWT service with same config
        jwtService.init(false, _secretCode, _tokenExpires);
    },

    app: function () {
        var authApp = express();

        /**
         * POST /api/signin
         * Validate user, fetch permissions, and issue JWT
         */
        authApp.post('/api/signin', async function (req, res) {
            console.log('[Auth] POST /api/signin request for:', req.body.username);
            try {
                const { username, password } = req.body;

                // 1) Find user
                const user = await prisma.user.findUnique({
                    where: { username },
                    include: { groups: true }
                });

                if (!user) {
                    console.log('[Auth] User not found:', username);
                    return res
                        .status(401)
                        .json({ status: 'error', message: 'Invalid username/password' });
                }

                // 2) Validate password
                const match = await bcrypt.compare(password, user.password);
                if (!match) {
                    console.log('[Auth] Password mismatch for:', username);
                    return res
                        .status(401)
                        .json({ status: 'error', message: 'Invalid username/password' });
                }

                console.log('[Auth] Password matched. Loading full user details...');

                // 3) Load full RBAC structure
                const fullUser = await prisma.user.findUnique({
                    where: { id: user.id },
                    include: {
                        groups: {
                            include: {
                                group: {
                                    include: {
                                        GroupPermissions: {
                                            include: { GroupPermission: true }
                                        },
                                        modulePermissions: {
                                            include: {
                                                module: true,
                                                permission: true
                                            }
                                        }
                                    }
                                }
                            }
                        },
                        modules: {
                            include: {
                                module: {
                                    include: {
                                        permissions: {
                                            include: { permission: true }
                                        }
                                    }
                                }
                            }
                        },
                        organization: true // Resolve organization details
                    }
                });

                console.log('[Auth] Full user loaded. Groups count:', fullUser.groups.length);

                const org = fullUser.organization;
                const orgId = fullUser.orgId;
                let orgType = org?.type?.toLowerCase();

                // 4) Organization Status Check
                if (org && org.status === 'suspended') {
                    console.log('[Auth] Organization suspended:', orgId);
                    return res.status(403).json({
                        status: 'error',
                        message: 'Your organization is suspended. Please contact support.'
                    });
                }

                // 5) Resolve Subscription
                const subscription = orgId ? await orgSubscriptionsService.getSubscriptionForOrg(orgId) : null;
                const hasActiveSubscription = !!subscription;

                // Temporary fallback for legacy admin
                if (!orgId) {
                    orgType = 'provider';
                    const providerOrg = await prisma.organization.findFirst({
                        where: { type: 'provider' }
                    });
                    if (providerOrg) {
                        fullUser.orgId = providerOrg.id;
                    }
                }

                // Use the updated orgId after potential fallback resolution for the token
                const tokenOrgId = fullUser.orgId;

                /**
                 * EXTRACT PERMISSIONS (Omitted duplicate logic for brevity, keeping existing flow)
                 */
                const groupPermissions = fullUser.groups.flatMap(g => (g.group?.GroupPermissions || []).map(j => j.GroupPermission?.name).filter(Boolean));
                const groupModulePermissions = fullUser.groups.flatMap(g => (g.group?.modulePermissions || []).map(mp => (mp.module && mp.permission) ? `${mp.module.name}.${mp.permission.name}` : null).filter(Boolean));
                const directModulePermissions = fullUser.modules.flatMap(m => (m.module?.permissions || []).map(j => (m.module && j.permission) ? `${m.module.name}.${j.permission.name}` : null).filter(Boolean));

                const permissions = [...new Set([...groupPermissions, ...groupModulePermissions, ...directModulePermissions])];

                console.log('[Auth] Permissions extracted:', permissions.length);

                // Calculate Legacy Bitmask
                let legacyGroups = 0;
                try {
                    legacyGroups = fullUser.groups.reduce((mask, ug) => mask | (ug.group?.un || 0), 0);
                    console.log('[Auth] Legacy bitmask calculated:', legacyGroups);
                } catch (e) {
                    console.error('[Auth] Bitmask calculation error:', e);
                }

                const userData = {
                    id: fullUser.id,
                    username: fullUser.username,
                    fullname: fullUser.fullName,
                    groups: legacyGroups,
                    info: fullUser.info,
                    permissions,
                    orgId: tokenOrgId,
                    orgType,
                    hasActiveSubscription,
                    userType: fullUser.userType
                };

                // 6) Issue Enriched JWT
                const token = jwtService.createToken({
                    id: fullUser.id,
                    username: fullUser.username,
                    groups: userData.groups,
                    permissions: permissions,
                    orgId: tokenOrgId,
                    orgType,
                    hasActiveSubscription,
                    userType: fullUser.userType
                });

                // 7) Send response
                console.log('[Auth API] Signin Success. User:', userData.username, 'OrgType:', userData.orgType);
                return res.json({
                    status: 'success',
                    message: 'user authenticated',
                    data: {
                        ...userData,
                        token
                    }
                });

            } catch (err) {
                console.error("SIGNIN ERROR:", err);
                return res.status(400).json({
                    status: 'error',
                    message: err.toString()
                });
            }
        });

        return authApp;
    }
};
