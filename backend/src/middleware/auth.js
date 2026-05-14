/**
 * Authentication Middleware
 * Local JSON JWT verification and role-based access control
 */

const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const { ensureDB, readDB } = require('../config/localStore');

/**
 * Verify JWT token from Authorization header
 */
const authenticate = async (req, res, next) => {
  try {
    ensureDB();

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const db = readDB();
    const user = db.users.find((item) => item.id === decoded.userId);

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active,
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
    }

    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' });
    }

    logger.error('Auth middleware error:', err);
    res.status(500).json({ error: 'Authentication error' });
  }
};

/**
 * Require specific role(s)
 */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }

  next();
};

/**
 * Check router-level access permission
 */
const checkRouterAccess = (permission = 'read') => async (req, res, next) => {
  try {
    ensureDB();

    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    if (req.user.role === 'superadmin') {
      return next();
    }

    const routerId = req.params.routerId || req.params.id || req.body.routerId;

    if (!routerId) {
      return res.status(400).json({ error: 'Router ID required' });
    }

    const db = readDB();

    const perm = db.user_router_permissions.find(
      (item) => item.user_id === req.user.id && item.router_id === routerId
    );

    if (!perm) {
      return res.status(403).json({ error: 'No access to this router' });
    }

    const permMap = {
      read: 'can_read',
      write: 'can_write',
      delete: 'can_delete',
    };

    if (!perm[permMap[permission]]) {
      return res.status(403).json({ error: `No ${permission} permission for this router` });
    }

    next();
  } catch (err) {
    logger.error('Router access check error:', err);
    res.status(500).json({ error: 'Permission check failed' });
  }
};

/**
 * Check module-level access
 */
const checkModuleAccess = (module, permission = 'read') => async (req, res, next) => {
  try {
    ensureDB();

    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    if (req.user.role === 'superadmin') {
      return next();
    }

    const db = readDB();

    const perm = db.user_module_permissions.find(
      (item) => item.user_id === req.user.id && item.module_name === module
    );

    if (!perm) {
      return res.status(403).json({ error: `No access to ${module} module` });
    }

    const permMap = {
      read: 'can_read',
      write: 'can_write',
      delete: 'can_delete',
    };

    if (!perm[permMap[permission]]) {
      return res.status(403).json({ error: `No ${permission} permission for ${module}` });
    }

    next();
  } catch (err) {
    logger.error('Module access check error:', err);
    res.status(500).json({ error: 'Permission check failed' });
  }
};

module.exports = {
  authenticate,
  requireRole,
  checkRouterAccess,
  checkModuleAccess,
};