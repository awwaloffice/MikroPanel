/**
 * Authentication Controller
 * Local JSON auth: login, logout, token refresh, and user profile
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');
const { startPreloadAfterLogin } = require('../services/preloadCache');
const {
  ensureDB,
  readDB,
  writeDB,
  addAuditLog,
  now,
} = require('../config/localStore');

/**
 * Generate JWT access token
 */
function generateAccessToken(userId, role) {
  return jwt.sign(
    { userId, role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

/**
 * Generate refresh token
 */
function generateRefreshToken() {
  return `${uuidv4()}-${uuidv4()}`;
}

function safeUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.full_name,
    full_name: user.full_name,
    role: user.role,
    is_active: user.is_active,
    last_login: user.last_login,
    created_at: user.created_at,
  };
}

/**
 * POST /api/auth/login
 */
const login = async (req, res) => {
  try {
    ensureDB();

    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const db = readDB();

    const user = db.users.find(
      (item) =>
        item.username === username ||
        String(item.email || '').toLowerCase() === String(username).toLowerCase()
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is disabled' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const accessToken = generateAccessToken(user.id, user.role);
    const refreshToken = generateRefreshToken();
    const refreshExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.refresh_tokens.push({
      id: uuidv4(),
      user_id: user.id,
      token: refreshToken,
      expires_at: refreshExpiry,
      created_at: now(),
    });

    user.last_login = now();
    user.updated_at = now();

    writeDB(db);

    addAuditLog({
      user_id: user.id,
      action: 'login',
      module: 'auth',
      ip_address: req.ip,
      user_agent: req.headers['user-agent'],
      details: { success: true },
    });

    logger.info(`User logged in: ${user.username} from ${req.ip}`);

    res.json({
      accessToken,
      refreshToken,
      user: safeUser(user),
    });

    startPreloadAfterLogin({
      id: user.id,
      username: user.username,
      role: user.role,
    });
  } catch (err) {
    logger.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
};

/**
 * POST /api/auth/refresh
 */
const refreshToken = async (req, res) => {
  try {
    ensureDB();

    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }

    const db = readDB();
    const tokenRow = db.refresh_tokens.find(
      (item) => item.token === refreshToken && new Date(item.expires_at).getTime() > Date.now()
    );

    if (!tokenRow) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const user = db.users.find((item) => item.id === tokenRow.user_id);

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const newAccessToken = generateAccessToken(user.id, user.role);

    res.json({ accessToken: newAccessToken });
  } catch (err) {
    logger.error('Token refresh error:', err);
    res.status(500).json({ error: 'Token refresh failed' });
  }
};

/**
 * POST /api/auth/logout
 */
const logout = async (req, res) => {
  try {
    ensureDB();

    const { refreshToken } = req.body;
    const db = readDB();

    if (refreshToken) {
      db.refresh_tokens = db.refresh_tokens.filter((item) => item.token !== refreshToken);
      writeDB(db);
    }

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'logout',
      module: 'auth',
    });

    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    logger.error('Logout error:', err);
    res.status(500).json({ error: 'Logout failed' });
  }
};

/**
 * GET /api/auth/me
 */
const getMe = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();
    const user = db.users.find((item) => item.id === req.user.id);

    if (!user || !user.is_active) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(safeUser(user));
  } catch (err) {
    logger.error('Get profile error:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

/**
 * PUT /api/auth/change-password
 */
const changePassword = async (req, res) => {
  try {
    ensureDB();

    if (req.user?.role === 'readonly') {
      return res.status(403).json({
        error: 'Read-only users are not allowed to change password',
      });
    }

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Both passwords required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const db = readDB();
    const user = db.users.find((item) => item.id === req.user.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const match = await bcrypt.compare(currentPassword, user.password_hash);

    if (!match) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    user.password_hash = await bcrypt.hash(newPassword, 12);
    user.updated_at = now();

    db.refresh_tokens = db.refresh_tokens.filter((item) => item.user_id !== user.id);

    writeDB(db);

    addAuditLog({
      user_id: user.id,
      action: 'change_password',
      module: 'auth',
    });

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    logger.error('Change password error:', err);
    res.status(500).json({ error: 'Password change failed' });
  }
};

module.exports = {
  login,
  refreshToken,
  logout,
  getMe,
  changePassword,
};