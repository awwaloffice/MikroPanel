/**
 * MikroTik Panel - Main Server
 * Express + Socket.IO backend with local JSON storage
 */

require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');

const routes = require('./routes/index');
const logger = require('./utils/logger');
const mikrotik = require('./services/mikrotik');
const {
  ensureDB,
  readDB,
  writeDB,
  addAuditLog,
  addSystemLog,
  now,
} = require('./config/localStore');

ensureDB();

const app = express();
const server = http.createServer(app);

// ── Socket.IO ─────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'https://mikro-panel-frontend.vercel.app',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Socket.IO auth middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;

  if (!token) {
    return next(new Error('No token'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.userId;
    socket.role = decoded.role;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

// Realtime update intervals per router
const realtimeIntervals = new Map();

io.on('connection', (socket) => {
  logger.info(`Socket connected: ${socket.id} (user: ${socket.userId})`);

  socket.on('subscribe:router', async (routerId) => {
    socket.join(`router:${routerId}`);
    logger.debug(`Socket ${socket.id} subscribed to router ${routerId}`);

    if (!realtimeIntervals.has(routerId)) {
      const interval = setInterval(async () => {
        const room = `router:${routerId}`;

        if (io.sockets.adapter.rooms.get(room)?.size === 0) {
          clearInterval(interval);
          realtimeIntervals.delete(routerId);
          return;
        }

        try {
          const db = readDB();
          const router = db.routers.find((item) => item.id === routerId);

          if (!router) return;

          const [resource, pppActive, interfaces] = await Promise.allSettled([
            mikrotik.getSystemResource(router),
            mikrotik.getPPPActive(router),
            mikrotik.getInterfaces(router),
          ]);

          const resourceData = resource.status === 'fulfilled' ? resource.value : {};
          const pppData = pppActive.status === 'fulfilled' ? pppActive.value : [];
          const ifaceData = interfaces.status === 'fulfilled' ? interfaces.value : [];

          io.to(room).emit('router:update', {
            routerId,
            timestamp: new Date().toISOString(),
            cpu: parseInt(resourceData['cpu-load'], 10) || 0,
            memoryUsed:
              (parseInt(resourceData['total-memory'], 10) || 0) -
              (parseInt(resourceData['free-memory'], 10) || 0),
            memoryTotal: parseInt(resourceData['total-memory'], 10) || 0,
            pppActiveCount: pppData.length,
            onlineInterfaces: ifaceData.filter((item) => item.running === 'true').length,
            uptime: resourceData.uptime || '',
          });

          const freshDB = readDB();
          const freshRouter = freshDB.routers.find((item) => item.id === routerId);

          if (freshRouter) {
            freshRouter.last_seen = now();
            freshRouter.status = 'online';
            freshRouter.updated_at = now();
            writeDB(freshDB);
          }
        } catch (err) {
          io.to(`router:${routerId}`).emit('router:error', {
            routerId,
            error: err.message,
          });

          try {
            const db = readDB();
            const router = db.routers.find((item) => item.id === routerId);

            if (router) {
              router.status = 'offline';
              router.updated_at = now();
              writeDB(db);
            }

            addSystemLog({
              level: 'warn',
              module: 'socket-router-update',
              message: err.message,
              details: { routerId },
            });
          } catch {}
        }
      }, 5000);

      realtimeIntervals.set(routerId, interval);
    }
  });

  socket.on('unsubscribe:router', (routerId) => {
    socket.leave(`router:${routerId}`);
  });

  socket.on('disconnect', () => {
    logger.info(`Socket disconnected: ${socket.id}`);
  });
});

// ── Middleware ────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));

app.use(cors({
  origin: process.env.FRONTEND_URL || 'https://mikro-panel-frontend.vercel.app',
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(
  morgan('combined', {
    stream: {
      write: (msg) => logger.http(msg.trim()),
    },
  })
);

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100000,
  message: {
    error: 'Too many requests, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,

  // Local MikroTik panel uses many live polling requests.
  // Only keep login rate limit; skip general API module rate limit.
  skip: (req) => true,
});

app.use('/api', limiter);

// Auth rate limit
const authLimiter = rateLimit({
  windowMs: 900000,
  max: 20,
  message: {
    error: 'Too many login attempts',
  },
});

app.use('/api/auth/login', authLimiter);

// ── Audit Logger ──────────────────────────────────────
// Logs successful router configuration changes/removes into backend/data/auditLogs.json.
// This catches module actions like PPP, Interfaces, Firewall, Queues, Pools, Tools, etc.
function sanitizeAuditBody(body = {}) {
  const hiddenKeys = new Set([
    'password',
    'api_password',
    'refreshToken',
    'token',
    'currentPassword',
    'newPassword',
  ]);

  const clean = {};

  Object.entries(body || {}).forEach(([key, value]) => {
    if (hiddenKeys.has(key)) {
      clean[key] = '***';
      return;
    }

    if (value === undefined) return;

    if (typeof value === 'object' && value !== null) {
      clean[key] = '[object]';
      return;
    }

    clean[key] = value;
  });

  return clean;
}

function getAuditUserId(req) {
  try {
    const authHeader = req.headers.authorization || '';

    if (!authHeader.startsWith('Bearer ')) {
      return null;
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    return decoded.userId || null;
  } catch {
    return null;
  }
}

function getAuditRouterId(req) {
  const match = req.originalUrl.match(/^\/api\/routers\/([^/?]+)/);

  if (!match) return null;

  const id = decodeURIComponent(match[1]);

  // Do not treat generic collection route as router id.
  if (!id || id === 'undefined' || id === 'null') return null;

  return id;
}

function getAuditModule(req) {
  const path = req.originalUrl.split('?')[0];

  if (path.includes('/ppp/')) return 'ppp';
  if (path.includes('/interfaces')) return 'interfaces';
  if (path.includes('/firewall/')) return 'firewall';
  if (path.includes('/extra/queues')) return 'queues';
  if (path.includes('/extra/queue-types')) return 'queue-types';
  if (path.includes('/extra/router-ports')) return 'router-ports';
  if (path.includes('/dhcp/')) return 'dhcp';
  if (path.includes('/pools')) return 'pools';
  if (path.includes('/tools/')) return 'tools';
  if (path.includes('/system-users')) return 'system-users';
  if (path.match(/^\/api\/routers\/[^/]+$/)) return 'routers';

  return 'router-config';
}

function getAuditAction(req) {
  const method = req.method.toUpperCase();
  const path = req.originalUrl.split('?')[0];

  if (path.includes('/toggle')) return 'toggle';
  if (path.includes('/disconnect')) return 'disconnect';
  if (path.includes('/reboot')) return 'reboot';
  if (path.includes('/connect')) return 'connect';
  if (method === 'POST') return 'create';
  if (method === 'PUT' || method === 'PATCH') return 'update';
  if (method === 'DELETE') return 'delete';

  return method.toLowerCase();
}

function auditRouterConfigChanges(req, res, next) {
  const method = req.method.toUpperCase();
  const path = req.originalUrl.split('?')[0];

  const shouldAudit =
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
    path.startsWith('/api/routers/') &&
    !path.includes('/dashboard') &&
    !path.includes('/metrics/history') &&
    !path.endsWith('/connect');

  if (!shouldAudit) {
    return next();
  }

  res.on('finish', () => {
    if (res.statusCode >= 400) return;

    try {
      const routerId = getAuditRouterId(req);
      const db = readDB();
      const router = db.routers.find((item) => item.id === routerId);

      addAuditLog({
        user_id: getAuditUserId(req),
        router_id: routerId,
        action: getAuditAction(req),
        module: getAuditModule(req),
        ip_address: req.ip,
        user_agent: req.headers['user-agent'],
        details: {
          method,
          path,
          router: router?.name || routerId,
          params: req.params || {},
          body: sanitizeAuditBody(req.body),
        },
      });
    } catch (err) {
      logger.warn(`Audit log skipped: ${err.message}`);

      try {
        addSystemLog({
          level: 'warn',
          module: 'audit',
          message: `Audit log skipped: ${err.message}`,
          details: { path, method },
        });
      } catch {}
    }
  });

  next();
}

app.use(auditRouterConfigChanges);

// ── Routes ────────────────────────────────────────────
app.use('/api', routes);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    storage: 'local-json',
    auditStorage: 'auditLogs.json',
    systemStorage: 'systemLogs.json',
    timestamp: new Date().toISOString(),
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);

  try {
    addSystemLog({
      level: 'error',
      module: 'server',
      message: err.message,
      details: {
        path: req.originalUrl,
        method: req.method,
      },
    });
  } catch {}

  res.status(500).json({
    error:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
  });
});

// ── Start ─────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  logger.info(`Server running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
  logger.info('Storage: local JSON');
  logger.info('Audit Logs: backend/data/auditLogs.json');
  logger.info('System Logs: backend/data/systemLogs.json');
});

module.exports = { app, io };