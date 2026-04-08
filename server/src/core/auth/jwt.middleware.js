'use strict';

/**
 * Platform Core - JWT Middleware
 * Middleware for verifying JWT tokens in API requests
 */

const jwt = require('jsonwebtoken');
const jwtService = require('./jwt.service');

function verifyToken(req, res, next) {
    let token = req.headers['x-access-token'];

    if (!token && req.headers['authorization']) {
        const authHeader = req.headers['authorization'];
        if (authHeader.startsWith('Bearer ')) {
            token = authHeader.substring(7);
        }
    }

    if (!token) {
        token = jwtService.getGuestToken();
    }

    if (token) {
        // Check if we need to enforce secret
        const secret = jwtService.secretCode || 'default_secret_fallback';

        jwt.verify(token, secret, (err, decoded) => {
            if (err) {
                console.log("[JWT] Verification failed:", err.message);
                req.userId = "guest";
                req.userGroups = ["guest"];
                req.userPermissions = [];
                req.user = { id: 'guest', groups: ['guest'], permissions: [] };
            } else {
                req.userId = decoded.id;
                req.userGroups = decoded.groups;
                req.userPermissions = decoded.permissions || [];
                req.userOrgId = decoded.orgId;
                req.userOrgType = decoded.orgType;
                req.userHasActiveSubscription = decoded.hasActiveSubscription;
                req.userType = decoded.userType;

                req.user = {
                    id: decoded.id,
                    username: decoded.username,
                    groups: decoded.groups,
                    permissions: decoded.permissions || [],
                    orgId: decoded.orgId,
                    orgType: decoded.orgType,
                    hasActiveSubscription: decoded.hasActiveSubscription,
                    userType: decoded.userType
                };

                if (req.headers['x-auth-user']) {
                    try {
                        const headerUser = JSON.parse(req.headers['x-auth-user']);
                        // Validation logic here if needed
                    } catch (e) { console.error("Bad x-auth-user header"); }
                }
            }
            next();
        });
    } else {
        req.user = null;
        req.userId = null;
        req.userGroups = null;
        req.userPermissions = [];
        next();
    }
}

function requireAuth(req, res, next) {
    if (!req.userId || req.userId === "guest") {
        return res.status(401).json({ error: "unauthorized_error", message: "Authentication required" });
    }
    next();
}

function requireAdmin(req, res, next) {
    if (!jwtService.haveAdminPermission(req.userGroups)) {
        return res.status(403).json({ error: "forbidden_error", message: "Admin permission required" });
    }
    next();
}

function requirePermission(permission) {
    return (req, res, next) => {
        if (!req.userPermissions || !req.userPermissions.includes(permission)) {
            return res.status(403).json({ error: "forbidden_error", message: `Permission '${permission}' required` });
        }
        next();
    };
}

module.exports = {
    verifyToken,
    requireAuth,
    requireAdmin,
    requirePermission
};
