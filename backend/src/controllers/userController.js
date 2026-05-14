/**
 * User Management Controller
 * Local JSON users and permissions
 */

const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');
const {
  ensureDB,
  readDB,
  writeDB,
  addAuditLog,
  getAuditLogsData,
  saveAuditLogsData,
  now,
} = require('../config/localStore');

function safeUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    full_name: user.full_name,
    fullName: user.full_name,
    role: user.role,
    is_active: user.is_active,
    last_login: user.last_login,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

/**
 * GET /api/users
 */
const getUsers = async (req, res) => {
  try {
    ensureDB();

    const { search, role, page = 1, limit = 20 } = req.query;

    const db = readDB();
    let users = [...db.users];

    if (search) {
      const keyword = String(search).toLowerCase();

      users = users.filter(
        (user) =>
          String(user.username || '').toLowerCase().includes(keyword) ||
          String(user.email || '').toLowerCase().includes(keyword) ||
          String(user.full_name || '').toLowerCase().includes(keyword)
      );
    }

    if (role) {
      users = users.filter((user) => user.role === role);
    }

    users.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    );

    const pageNumber = parseInt(page, 10) || 1;
    const limitNumber = parseInt(limit, 10) || 20;
    const offset = (pageNumber - 1) * limitNumber;

    const pagedUsers = users.slice(offset, offset + limitNumber);

    res.json({
      users: pagedUsers.map(safeUser),
      total: users.length,
      page: pageNumber,
      limit: limitNumber,
    });
  } catch (err) {
    logger.error('Get users error:', err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
};

/**
 * GET /api/users/:id
 */
const getUser = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();
    const user = db.users.find((item) => item.id === req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const routerPermissions = db.user_router_permissions
      .filter((perm) => perm.user_id === req.params.id)
      .map((perm) => {
        const router = db.routers.find((item) => item.id === perm.router_id);

        return {
          ...perm,
          router_name: router?.name || 'Unknown Router',
        };
      });

    const modulePermissions = db.user_module_permissions.filter(
      (perm) => perm.user_id === req.params.id
    );

    res.json({
      ...safeUser(user),
      routerPermissions,
      modulePermissions,
    });
  } catch (err) {
    logger.error('Get user error:', err);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
};

/**
 * POST /api/users
 */
const createUser = async (req, res) => {
  try {
    ensureDB();

    const {
      username,
      email,
      password,
      full_name,
      fullName,
      role = 'readonly',
      is_active = true,
    } = req.body;

    const finalFullName = full_name || fullName || '';

    if (!username || !email || !password) {
      return res.status(400).json({
        error: 'Username, email and password required',
      });
    }

    if (!['superadmin', 'admin', 'write', 'readonly'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    if (role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({
        error: 'Only superadmin can create superadmin users',
      });
    }

    const db = readDB();

    const duplicate = db.users.find(
      (user) =>
        String(user.username || '').toLowerCase() ===
          String(username).toLowerCase() ||
        String(user.email || '').toLowerCase() === String(email).toLowerCase()
    );

    if (duplicate) {
      return res.status(409).json({
        error: 'Username or email already exists',
      });
    }

    const user = {
      id: uuidv4(),
      username,
      email,
      password_hash: await bcrypt.hash(password, 12),
      full_name: finalFullName,
      role,
      is_active,
      last_login: null,
      created_at: now(),
      updated_at: now(),
    };

    db.users.push(user);
    writeDB(db);

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'create_user',
      module: 'users',
      details: { created: username, role },
    });

    res.status(201).json(safeUser(user));
  } catch (err) {
    logger.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
};

/**
 * PUT /api/users/:id
 */
const updateUser = async (req, res) => {
  try {
    ensureDB();

    const {
      email,
      full_name,
      fullName,
      role,
      is_active,
    } = req.body;

    if (role && !['superadmin', 'admin', 'write', 'readonly'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    if (role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({
        error: 'Only superadmin can assign superadmin role',
      });
    }

    const db = readDB();
    const user = db.users.find((item) => item.id === req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({
        error: 'Only superadmin can edit superadmin users',
      });
    }

    if (email !== undefined) {
      const duplicateEmail = db.users.find(
        (item) =>
          item.id !== user.id &&
          String(item.email || '').toLowerCase() === String(email).toLowerCase()
      );

      if (duplicateEmail) {
        return res.status(409).json({ error: 'Email already exists' });
      }

      user.email = email;
    }

    if (full_name !== undefined || fullName !== undefined) {
      user.full_name = full_name !== undefined ? full_name : fullName;
    }

    if (role !== undefined) {
      user.role = role;
    }

    if (is_active !== undefined) {
      user.is_active = is_active;
    }

    user.updated_at = now();

    writeDB(db);

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'update_user',
      module: 'users',
      details: { updated: user.username, role: user.role },
    });

    res.json(safeUser(user));
  } catch (err) {
    logger.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
};

/**
 * DELETE /api/users/:id
 */
const deleteUser = async (req, res) => {
  try {
    ensureDB();

    if (req.params.id === req.user.id) {
      return res.status(400).json({
        error: 'Cannot delete your own account',
      });
    }

    const db = readDB();
    const index = db.users.findIndex((item) => item.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = db.users[index];

    db.users.splice(index, 1);

    db.refresh_tokens = db.refresh_tokens.filter(
      (item) => item.user_id !== req.params.id
    );

    db.user_router_permissions = db.user_router_permissions.filter(
      (item) => item.user_id !== req.params.id
    );

    db.user_module_permissions = db.user_module_permissions.filter(
      (item) => item.user_id !== req.params.id
    );

    writeDB(db);

    const auditLogs = getAuditLogsData().filter(
      (item) => item.user_id !== req.params.id
    );
    saveAuditLogsData(auditLogs);

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'delete_user',
      module: 'users',
      details: { deleted: user.username, role: user.role },
      ip_address: req.ip,
      user_agent: req.headers['user-agent'],
    });

    res.json({
      message: `User "${user.username}" deleted`,
    });
  } catch (err) {
    logger.error('Delete user error:', err);
    res.status(500).json({ error: 'Failed to delete user' });
  }
};

/**
 * PUT /api/users/:id/reset-password
 */
const resetPassword = async (req, res) => {
  try {
    ensureDB();

    const { newPassword, password } = req.body;
    const finalPassword = newPassword || password;

    if (!finalPassword || finalPassword.length < 8) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters',
      });
    }

    const db = readDB();
    const user = db.users.find((item) => item.id === req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role === 'superadmin' && req.user.role !== 'superadmin') {
      return res.status(403).json({
        error: 'Only superadmin can reset superadmin password',
      });
    }

    user.password_hash = await bcrypt.hash(finalPassword, 12);
    user.updated_at = now();

    db.refresh_tokens = db.refresh_tokens.filter(
      (item) => item.user_id !== user.id
    );

    writeDB(db);

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'reset_password',
      module: 'users',
      details: { target: user.username },
    });

    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    logger.error('Reset password error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
};

const DEFAULT_AUDIT_SETTINGS = {
  auto_delete: true,
  retention_days: 90,
  max_logs: 5000,
};

function getAuditSettingsFromDB(db) {
  if (!db.audit_settings || typeof db.audit_settings !== 'object') {
    db.audit_settings = { ...DEFAULT_AUDIT_SETTINGS };
  }

  return {
    auto_delete: db.audit_settings.auto_delete !== false,
    retention_days:
      parseInt(db.audit_settings.retention_days, 10) ||
      DEFAULT_AUDIT_SETTINGS.retention_days,
    max_logs:
      parseInt(db.audit_settings.max_logs, 10) ||
      DEFAULT_AUDIT_SETTINGS.max_logs,
  };
}

function cleanupAuditLogsList(logs, overrideSettings = null, db = null) {
  const settings = overrideSettings || getAuditSettingsFromDB(db || {});
  const safeLogs = Array.isArray(logs) ? [...logs] : [];
  const before = safeLogs.length;

  let cleanedLogs = safeLogs;

  if (settings.auto_delete !== false && settings.retention_days > 0) {
    const cutoff = Date.now() - settings.retention_days * 24 * 60 * 60 * 1000;
    cleanedLogs = cleanedLogs.filter((item) => {
      const t = new Date(item.created_at || 0).getTime();
      return !Number.isNaN(t) && t >= cutoff;
    });
  }

  if (settings.max_logs > 0 && cleanedLogs.length > settings.max_logs) {
    cleanedLogs.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    );
    cleanedLogs = cleanedLogs.slice(0, settings.max_logs);
  }

  return {
    logs: cleanedLogs,
    removed: before - cleanedLogs.length,
  };
}

function titleCase(value) {
  return String(value || '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function summarizeBody(body = {}) {
  if (!body || typeof body !== 'object') return '';

  const hiddenKeys = new Set(['password', 'api_password', 'token', 'refreshToken']);

  return Object.entries(body)
    .filter(
      ([key, value]) =>
        !hiddenKeys.has(key) &&
        value !== undefined &&
        value !== null &&
        value !== ''
    )
    .map(([key, value]) => `${titleCase(key)}: ${String(value)}`)
    .slice(0, 8)
    .join(', ');
}

function readableActionWord(action) {
  const map = {
    create: 'created',
    update: 'updated',
    delete: 'deleted',
    toggle: 'changed',
    disconnect: 'disconnected',
    reboot: 'rebooted',
    login: 'logged in',
  };

  return map[action] || String(action || 'changed');
}

function buildHumanAuditDetails(item) {
  const details = item.details || {};
  const body = details.body || {};
  const path = String(details.path || '');
  const moduleName = titleCase(item.module || 'activity');
  const action = String(item.action || '').toLowerCase();
  const bodyText = summarizeBody(body);

  if (item.module === 'auth' && item.action === 'login') {
    return 'User logged in successfully';
  }

  if (item.module === 'users') {
    const target = details.created || details.updated || details.deleted || body.username || '';
    return `Panel user ${readableActionWord(action)}${target ? `: ${target}` : ''}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/interfaces/toggle')) {
    if (body.enabled === true) return `Interface enabled${body.id ? `: ${body.id}` : ''}`;
    if (body.enabled === false) return `Interface disabled${body.id ? `: ${body.id}` : ''}`;
    return 'Interface enable/disable changed';
  }

  if (path.includes('/ppp/secrets')) {
    return `PPP secret ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/ppp/profiles')) {
    return `PPP profile ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/ppp/active')) {
    return `PPP active user ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/firewall/filter')) {
    return `Firewall filter rule ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/firewall/nat')) {
    return `Firewall NAT rule ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/firewall/mangle')) {
    return `Firewall mangle rule ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/extra/queues')) {
    return `Simple queue ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/extra/queue-types')) {
    return `Queue type ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/pools')) {
    return `IP pool ${readableActionWord(action)}${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/tools/')) {
    return `Tool command executed${bodyText ? ` — ${bodyText}` : ''}`;
  }

  if (path.includes('/reboot')) {
    return 'Router reboot command executed';
  }

  if (bodyText) {
    return `${moduleName} ${readableActionWord(action)} — ${bodyText}`;
  }

  return `${moduleName} ${readableActionWord(action)} successfully`;
}

/**
 * GET /api/audit-settings
 */
const getAuditSettings = async (req, res) => {
  try {
    ensureDB();
    const db = readDB();
    const settings = getAuditSettingsFromDB(db);
    writeDB(db);
    res.json(settings);
  } catch (err) {
    logger.error('Get audit settings error:', err);
    res.status(500).json({ error: 'Failed to fetch audit settings' });
  }
};

/**
 * PUT /api/audit-settings
 */
const updateAuditSettings = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();

    const settings = {
      auto_delete: req.body.auto_delete !== false,
      retention_days: Math.max(
        1,
        parseInt(req.body.retention_days, 10) ||
          DEFAULT_AUDIT_SETTINGS.retention_days
      ),
      max_logs: Math.max(
        100,
        parseInt(req.body.max_logs, 10) ||
          DEFAULT_AUDIT_SETTINGS.max_logs
      ),
    };

    db.audit_settings = settings;
    writeDB(db);

    const auditLogs = getAuditLogsData();
    const result = cleanupAuditLogsList(auditLogs, settings, db);

    if (result.removed > 0 || result.logs.length !== auditLogs.length) {
      saveAuditLogsData(result.logs);
    }

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'update_audit_settings',
      module: 'audit',
      details: { settings, removed: result.removed },
      ip_address: req.ip,
    });

    res.json({ settings, removed: result.removed });
  } catch (err) {
    logger.error('Update audit settings error:', err);
    res.status(500).json({ error: 'Failed to update audit settings' });
  }
};

/**
 * POST /api/audit-logs/cleanup
 */
const cleanupAuditLogs = async (req, res) => {
  try {
    ensureDB();
    const db = readDB();

    const currentSettings = getAuditSettingsFromDB(db);
    const settings = {
      ...currentSettings,
      auto_delete: req.body.auto_delete !== false,
      retention_days: Math.max(
        1,
        parseInt(req.body.retention_days, 10) || currentSettings.retention_days
      ),
      max_logs: Math.max(
        100,
        parseInt(req.body.max_logs, 10) || currentSettings.max_logs
      ),
    };

    const auditLogs = getAuditLogsData();
    const result = cleanupAuditLogsList(auditLogs, settings, db);
    saveAuditLogsData(result.logs);

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'cleanup_audit_logs',
      module: 'audit',
      details: { settings, removed: result.removed },
      ip_address: req.ip,
    });

    res.json({ removed: result.removed, settings });
  } catch (err) {
    logger.error('Cleanup audit logs error:', err);
    res.status(500).json({ error: 'Failed to cleanup audit logs' });
  }
};

/**
 * DELETE /api/audit-logs
 * Clear all activity audit logs immediately.
 */
const clearAllAuditLogs = async (req, res) => {
  try {
    ensureDB();

    const auditLogs = getAuditLogsData();
    const removed = auditLogs.length;

    saveAuditLogsData([]);

    res.json({
      success: true,
      removed,
      message: 'All audit logs cleared',
    });
  } catch (err) {
    logger.error('Clear all audit logs error:', err);
    res.status(500).json({ error: 'Failed to clear all audit logs' });
  }
};

/**
 * GET /api/audit-logs
 */
const getAuditLogs = async (req, res) => {
  try {
    ensureDB();

    const {
      search = '',
      userId = '',
      routerId = '',
      module = '',
      action = '',
      page = 1,
      limit = 100,
    } = req.query;

    const db = readDB();
    const auditSettings = getAuditSettingsFromDB(db);
    writeDB(db);

    const currentAuditLogs = getAuditLogsData();
    const cleanupResult = cleanupAuditLogsList(currentAuditLogs, auditSettings, db);

    if (cleanupResult.removed > 0) {
      saveAuditLogsData(cleanupResult.logs);
    }

    let logs = [...cleanupResult.logs];

    if (userId) {
      logs = logs.filter((item) => String(item.user_id || '') === String(userId));
    }

    if (routerId) {
      logs = logs.filter((item) => String(item.router_id || '') === String(routerId));
    }

    if (module) {
      logs = logs.filter((item) => String(item.module || '') === String(module));
    }

    if (action) {
      logs = logs.filter((item) => String(item.action || '') === String(action));
    }

    const enriched = logs.map((item) => {
      const user = db.users.find((u) => u.id === item.user_id);
      const router = db.routers.find((r) => r.id === item.router_id);

      return {
        ...item,
        username: user?.username || (item.user_id ? 'Deleted User' : 'System'),
        user_email: user?.email || '',
        router_name: router?.name || (item.router_id ? 'Deleted Router' : '—'),
        router_ip: router?.ip_address || '',
        human_details: buildHumanAuditDetails(item),
      };
    });

    if (search) {
      const keyword = String(search).toLowerCase();

      logs = enriched.filter((item) => {
        const detailText = JSON.stringify(item.details || {}).toLowerCase();

        return (
          String(item.username || '').toLowerCase().includes(keyword) ||
          String(item.router_name || '').toLowerCase().includes(keyword) ||
          String(item.router_ip || '').toLowerCase().includes(keyword) ||
          String(item.module || '').toLowerCase().includes(keyword) ||
          String(item.action || '').toLowerCase().includes(keyword) ||
          detailText.includes(keyword)
        );
      });
    } else {
      logs = enriched;
    }

    logs.sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    );

    const pageNumber = parseInt(page, 10) || 1;
    const limitNumber = Math.min(parseInt(limit, 10) || 100, 500);
    const offset = (pageNumber - 1) * limitNumber;
    const pagedLogs = logs.slice(offset, offset + limitNumber);

    const allAuditLogs = getAuditLogsData();

    const modules = Array.from(
      new Set(allAuditLogs.map((item) => item.module).filter(Boolean))
    ).sort();

    const actions = Array.from(
      new Set(allAuditLogs.map((item) => item.action).filter(Boolean))
    ).sort();

    res.json({
      logs: pagedLogs,
      total: logs.length,
      page: pageNumber,
      limit: limitNumber,
      modules,
      actions,
      settings: auditSettings,
    });
  } catch (err) {
    logger.error('Get audit logs error:', err);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};

/**
 * POST /api/users/:id/router-permissions
 */
const setRouterPermissions = async (req, res) => {
  try {
    ensureDB();

    const {
      routerId,
      router_id,
      can_read = true,
      can_write = false,
      can_delete = false,
    } = req.body;

    const finalRouterId = routerId || router_id;

    if (!finalRouterId) {
      return res.status(400).json({ error: 'Router ID required' });
    }

    const db = readDB();

    const user = db.users.find((item) => item.id === req.params.id);
    const router = db.routers.find((item) => item.id === finalRouterId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    const existing = db.user_router_permissions.find(
      (item) =>
        item.user_id === req.params.id &&
        item.router_id === finalRouterId
    );

    if (existing) {
      existing.can_read = can_read;
      existing.can_write = can_write;
      existing.can_delete = can_delete;
      existing.updated_at = now();
    } else {
      db.user_router_permissions.push({
        id: uuidv4(),
        user_id: req.params.id,
        router_id: finalRouterId,
        can_read,
        can_write,
        can_delete,
        created_at: now(),
        updated_at: now(),
      });
    }

    writeDB(db);

    res.json({ message: 'Router permissions updated' });
  } catch (err) {
    logger.error('Set router permissions error:', err);
    res.status(500).json({ error: 'Failed to set permissions' });
  }
};

/**
 * POST /api/users/:id/module-permissions
 */
const setModulePermissions = async (req, res) => {
  try {
    ensureDB();

    const {
      module_name,
      moduleName,
      can_read = true,
      can_write = false,
      can_delete = false,
    } = req.body;

    const finalModuleName = module_name || moduleName;

    if (!finalModuleName) {
      return res.status(400).json({ error: 'Module name required' });
    }

    const db = readDB();

    const user = db.users.find((item) => item.id === req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const existing = db.user_module_permissions.find(
      (item) =>
        item.user_id === req.params.id &&
        item.module_name === finalModuleName
    );

    if (existing) {
      existing.can_read = can_read;
      existing.can_write = can_write;
      existing.can_delete = can_delete;
      existing.updated_at = now();
    } else {
      db.user_module_permissions.push({
        id: uuidv4(),
        user_id: req.params.id,
        module_name: finalModuleName,
        can_read,
        can_write,
        can_delete,
        created_at: now(),
        updated_at: now(),
      });
    }

    writeDB(db);

    res.json({ message: 'Module permissions updated' });
  } catch (err) {
    logger.error('Set module permissions error:', err);
    res.status(500).json({ error: 'Failed to set permissions' });
  }
};

module.exports = {
  getUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  resetPassword,
  getAuditLogs,
  getAuditSettings,
  updateAuditSettings,
  cleanupAuditLogs,
  clearAllAuditLogs,
  setRouterPermissions,
  setModulePermissions,
};