const mikrotik = require('./mikrotik');
const logger = require('../utils/logger');
const { ensureDB, readDB, writeDB, now } = require('../config/localStore');

const preloadRunningUsers = new Set();

const PRELOAD_ROUTER_LIMIT = parseInt(
  process.env.PRELOAD_ROUTER_LIMIT || '20',
  10
);

const PRELOAD_DELAY_MS = parseInt(
  process.env.PRELOAD_DELAY_MS || '300',
  10
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeLoad(label, task) {
  try {
    await task();
    return true;
  } catch (err) {
    logger.warn(`Preload skipped ${label}: ${err.message}`);
    return false;
  }
}

async function preloadRouter(router) {
  logger.info(`Preloading router data: ${router.name} (${router.ip_address})`);

  await safeLoad('router info', () => mikrotik.getRouterInfo(router));

  await Promise.allSettled([
    safeLoad('interfaces', () => mikrotik.getInterfaces(router)),
    safeLoad('ppp active', () => mikrotik.getPPPActive(router)),
    safeLoad('ppp secrets', () => mikrotik.getPPPSecrets(router)),
    safeLoad('ppp profiles', () => mikrotik.getPPPProfiles(router)),
    safeLoad('ppp servers', () => mikrotik.getPPPServers(router)),
    safeLoad('ip pools', () => mikrotik.getIPPools(router)),
  ]);

  await Promise.allSettled([
    safeLoad('firewall filter', () => mikrotik.getFirewallFilter(router)),
    safeLoad('firewall nat', () => mikrotik.getFirewallNAT(router)),
    safeLoad('firewall mangle', () => mikrotik.getFirewallMangle(router)),
    safeLoad('simple queues', () => mikrotik.getSimpleQueues(router)),
    safeLoad('queue types', () => mikrotik.getQueueTypes(router)),
  ]);

  await Promise.allSettled([
    safeLoad('dhcp servers', () => mikrotik.getDHCPServers(router)),
    safeLoad('dhcp leases', () => mikrotik.getDHCPLeases(router)),
    safeLoad('dhcp networks', () => mikrotik.getDHCPNetworks(router)),
    safeLoad('router services', () => mikrotik.getRouterServices(router)),
  ]);

  const db = readDB();
  const storedRouter = db.routers.find((item) => item.id === router.id);

  if (storedRouter) {
    storedRouter.status = 'online';
    storedRouter.last_seen = now();
    storedRouter.last_connected = now();
    storedRouter.updated_at = now();
    writeDB(db);
  }
}

async function getRoutersForUser(user) {
  ensureDB();

  const db = readDB();

  let routers = [];

  if (user.role === 'superadmin' || user.role === 'admin') {
    routers = db.routers.filter((router) => router.is_active);
  } else {
    const allowedRouterIds = db.user_router_permissions
      .filter((perm) => perm.user_id === user.id && perm.can_read)
      .map((perm) => perm.router_id);

    routers = db.routers.filter(
      (router) => router.is_active && allowedRouterIds.includes(router.id)
    );
  }

  return routers
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
    .slice(0, PRELOAD_ROUTER_LIMIT);
}

async function preloadForUser(user) {
  const userKey = String(user.id);

  if (preloadRunningUsers.has(userKey)) {
    logger.info(`Preload already running for user ${user.username}`);
    return;
  }

  preloadRunningUsers.add(userKey);

  try {
    const routers = await getRoutersForUser(user);

    logger.info(
      `Starting backend preload for ${user.username}: ${routers.length} router(s)`
    );

    for (const router of routers) {
      await preloadRouter(router);
      await sleep(PRELOAD_DELAY_MS);
    }

    logger.info(`Backend preload finished for ${user.username}`);
  } catch (err) {
    logger.error('Backend preload error:', err);
  } finally {
    preloadRunningUsers.delete(userKey);
  }
}

function startPreloadAfterLogin(user) {
  setTimeout(() => {
    preloadForUser(user).catch((err) => {
      logger.error('Preload start error:', err);
    });
  }, 500);
}

module.exports = {
  startPreloadAfterLogin,
  preloadForUser,
};