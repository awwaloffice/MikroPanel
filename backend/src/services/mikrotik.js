/**
 * MikroTik RouterOS API Service
 * Handles all communication with MikroTik routers via RouterOS API
 * Uses node-routeros library
 */

const RouterOSAPI = require('node-routeros').RouterOSAPI;
const logger = require('../utils/logger');

// Connection pool - stores active connections per router
const connections = new Map();
const connecting = new Map();
const commandQueues = new Map();
const readCache = new Map();

const READ_CACHE_MS = parseInt(process.env.MIKROTIK_READ_CACHE_MS || "1500", 10);

function routerKey(routerOrId) {
  return String(typeof routerOrId === "object" ? routerOrId.id : routerOrId);
}

function isCacheableCommand(command) {
  return (
    command.endsWith("/print") &&
    command !== "/log/print" &&
    !command.includes("monitor-traffic")
  );
}

function getCacheKey(router, command, params) {
  return `${routerKey(router)}:${command}:${JSON.stringify(params || {})}`;
}

function clearRouterCache(routerId) {
  const prefix = `${routerKey(routerId)}:`;

  for (const key of readCache.keys()) {
    if (key.startsWith(prefix)) {
      readCache.delete(key);
    }
  }
}

/**
 * Get or create a connection to a router
 */
async function getConnection(router) {
  const key = routerKey(router);

  if (connections.has(key)) {
    const existing = connections.get(key);
    if (existing?.connected) return existing;
    connections.delete(key);
  }

  if (connecting.has(key)) {
    return await connecting.get(key);
  }

  const connectPromise = (async () => {
    const conn = new RouterOSAPI({
      host: router.ip_address,
      user: router.api_username,
      password: router.api_password,
      port: router.api_port || 8728,
      timeout: parseInt(process.env.MIKROTIK_API_TIMEOUT) || 7000,
    });

    await conn.connect();
    connections.set(key, conn);
    logger.info(`Connected to router ${router.name} (${router.ip_address})`);
    return conn;
  })();

  connecting.set(key, connectPromise);

  try {
    return await connectPromise;
  } finally {
    connecting.delete(key);
  }
}


/**
 * Disconnect from a router
 */
async function disconnect(routerId) {
  closeConnection(routerId);
  commandQueues.delete(routerId);
}

/**
 * Execute a RouterOS command
 */
function toRouterOSWords(params = {}) {
  if (!params || Object.keys(params).length === 0) return undefined;
  if (Array.isArray(params)) return params;

  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => {
      if (value === '') {
        return `=${key}=`;
      }

      if (key.startsWith('?')) {
        return `${key}=${value}`;
      }

      return `=${key}=${value}`;
    });
}

function requireRouterOSId(id, action) {
  if (!id || id === 'undefined' || id === 'null') {
    throw new Error(`${action} failed: missing RouterOS .id`);
  }
  return id;
}

async function runQueued(routerId, task) {
  const previous = commandQueues.get(routerId) || Promise.resolve();

  const next = previous
    .catch(() => { })
    .then(task)
    .finally(() => {
      if (commandQueues.get(routerId) === next) {
        commandQueues.delete(routerId);
      }
    });

  commandQueues.set(routerId, next);
  return next;
}

function closeConnection(routerId) {
  const key = routerKey(routerId);

  try {
    const conn = connections.get(key);
    if (conn) conn.close();
  } catch (e) {
    // ignore close error
  }

  connections.delete(key);
  connecting.delete(key);
}

async function executeCommand(router, command, params = {}) {
  return runQueued(router.id, async () => {
    const cacheable = isCacheableCommand(command);
    const cacheKey = cacheable ? getCacheKey(router, command, params) : null;

    if (cacheable && readCache.has(cacheKey)) {
      const cached = readCache.get(cacheKey);

      if (Date.now() - cached.time < READ_CACHE_MS) {
        return cached.data;
      }

      readCache.delete(cacheKey);
    }

    try {
      const conn = await getConnection(router);
      const words = toRouterOSWords(params);

      const result =
        words === undefined
          ? await conn.write(command)
          : await conn.write(command, words);

      if (cacheable) {
        readCache.set(cacheKey, {
          time: Date.now(),
          data: result,
        });
      } else {
        clearRouterCache(router.id);
      }

      return result;
    } catch (err) {
      logger.error(`Router API error [${router.name}] ${command}: ${err.message}`);
      closeConnection(router.id);
      clearRouterCache(router.id);
      throw err;
    }
  });
}

// ================================
// SYSTEM INFORMATION
// ================================

async function getSystemResource(router) {
  const result = await executeCommand(router, '/system/resource/print');
  return result[0] || {};
}

async function getSystemIdentity(router) {
  const result = await executeCommand(router, '/system/identity/print');
  return result[0] || {};
}

async function getSystemHealth(router) {
  try {
    const result = await executeCommand(router, '/system/health/print');
    return result[0] || {};
  } catch {
    return {};
  }
}

async function getSystemRouterboard(router) {
  try {
    const result = await executeCommand(router, '/system/routerboard/print');
    return result[0] || {};
  } catch (err) {
    if (
      err.message?.includes('no such command') ||
      err.message?.includes('no such command or directory') ||
      err.message?.includes('routerboard')
    ) {
      return {};
    }

    throw err;
  }
}

async function getRouterInfo(router) {
  const [resource, identity, health, routerboard] = await Promise.allSettled([
    getSystemResource(router),
    getSystemIdentity(router),
    getSystemHealth(router),
    getSystemRouterboard(router),
  ]);

  return {
    resource: resource.status === 'fulfilled' ? resource.value : {},
    identity: identity.status === 'fulfilled' ? identity.value : {},
    health: health.status === 'fulfilled' ? health.value : {},
    routerboard: routerboard.status === 'fulfilled' ? routerboard.value : {},
  };
}

// ================================
// INTERFACES
// ================================

async function getInterfaces(router) {
  const [interfacesResult, addressesResult, vlansResult, vxlanResult] =
    await Promise.allSettled([
      executeCommand(router, '/interface/print'),
      executeCommand(router, '/ip/address/print'),
      executeCommand(router, '/interface/vlan/print'),
      executeCommand(router, '/interface/vxlan/print'),
    ]);

  const interfaces =
    interfacesResult.status === 'fulfilled' ? interfacesResult.value : [];

  const addresses =
    addressesResult.status === 'fulfilled' ? addressesResult.value : [];

  const vlans =
    vlansResult.status === 'fulfilled' ? vlansResult.value : [];

  const vxlans =
    vxlanResult.status === 'fulfilled' ? vxlanResult.value : [];

  return interfaces.map((iface) => {
    const vlanInfo = vlans.find((vlan) => vlan.name === iface.name);
    const vxlanInfo = vxlans.find((vxlan) => vxlan.name === iface.name);

    return {
      ...iface,

      // VLAN extra fields
      'vlan-id': vlanInfo?.['vlan-id'] || iface['vlan-id'],
      interface: vlanInfo?.interface || vxlanInfo?.interface || iface.interface,

      // VXLAN extra fields
      vni: vxlanInfo?.vni || iface.vni,
      port: vxlanInfo?.port || iface.port,
      'group-address': vxlanInfo?.['group-address'] || iface['group-address'],
      'local-address': vxlanInfo?.['local-address'] || iface['local-address'],
      'learning': vxlanInfo?.learning || iface.learning,
      'arp': vxlanInfo?.arp || iface.arp,

      ipAddresses: addresses.filter((a) => a.interface === iface.name),
    };
  });
}

function formatInterfaceRate(bps) {
  const value = Number(bps || 0);

  if (!value) return '0kbps';

  if (value >= 1000000000) {
    return `${(value / 1000000000).toFixed(2)}gbps`;
  }

  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}mbps`;
  }

  return `${Math.round(value / 1000)}kbps`;
}

async function getInterfaceTraffic(router, interfaceName) {
  const traffic = await executeCommand(router, '/interface/monitor-traffic', {
    interface: interfaceName,
    once: '',
  });

  const row = Array.isArray(traffic) ? traffic[0] : traffic;

  const rx = Number(row?.['rx-bits-per-second'] || 0);
  const tx = Number(row?.['tx-bits-per-second'] || 0);

  return {
    interface: interfaceName,
    rxBps: rx,
    txBps: tx,
    uploadSpeed: formatInterfaceRate(tx),
    downloadSpeed: formatInterfaceRate(rx),
    raw: row || {},
  };
}

async function setInterfaceEnabled(router, interfaceId, enabled) {
  const cmd = enabled ? '/interface/enable' : '/interface/disable';
  return await executeCommand(router, cmd, { '.id': interfaceId });
}
function cleanInterfacePayload(data = {}) {
  const payload = { ...data };

  delete payload.type;
  delete payload.ipAddresses;
  delete payload.running;
  delete payload.dynamic;
  delete payload.slave;
  delete payload.actualMtu;
  delete payload["actual-mtu"];
  delete payload.defaultName;
  delete payload.default_name;
  delete payload["default-name"];
  delete payload.macAddress;
  delete payload.mac_address;
  delete payload["mac-address"];
  delete payload.l2mtu;
  delete payload["max-l2mtu"];
  delete payload["last-link-down-time"];
  delete payload["last-link-up-time"];
  delete payload["link-downs"];
  delete payload.vlanId;
  delete payload.vlan_id;
  delete payload.vlanid;

  // RouterOS VLAN uses "interface", not "port".
  // Frontend keeps port for VXLAN, so remove it for VLAN/Bridge payload.
  delete payload.port;

  Object.keys(payload).forEach((key) => {
    if (
      payload[key] === undefined ||
      payload[key] === null ||
      String(payload[key]).trim() === ''
    ) {
      delete payload[key];
    } else {
      payload[key] = String(payload[key]);
    }
  });

  return payload;
}

function cleanVxlanPayload(data = {}) {
  const payload = {
    name: data.name,
    vni: data.vni,
    port: data.port || '4789',
    mtu: data.mtu,
    comment: data.comment,
    disabled:
      data.disabled === true ||
      data.disabled === 'true' ||
      data.disabled === 'yes'
        ? 'yes'
        : data.disabled === false || data.disabled === 'false'
          ? 'no'
          : data.disabled,
    'local-address': data['local-address'] || data.localAddress,
    'group-address': data['group-address'] || data.groupAddress,
    interface: data.interface,
    learning: data.learning,
    arp: data.arp,
  };

  Object.keys(payload).forEach((key) => {
    if (
      payload[key] === undefined ||
      payload[key] === null ||
      String(payload[key]).trim() === ''
    ) {
      delete payload[key];
    }
  });

  return payload;
}
async function addInterface(router, data) {
  const type = String(data.type || '').toLowerCase();

  if (type === 'vlan') {
    const payload = cleanInterfacePayload(data);
    return await executeCommand(router, '/interface/vlan/add', payload);
  }

  if (type === 'bridge') {
    const payload = cleanInterfacePayload(data);
    return await executeCommand(router, '/interface/bridge/add', payload);
  }

  if (type === 'vxlan') {
    const payload = cleanVxlanPayload(data);

    if (!payload.name) {
      throw new Error('VXLAN name is required');
    }

    if (!payload.vni) {
      throw new Error('VXLAN VNI is required');
    }

    return await executeCommand(router, '/interface/vxlan/add', payload);
  }

  throw new Error(
    `Adding ${type} interface is not supported. You can add VLAN, Bridge, or VXLAN interfaces.`,
  );
}

async function editInterface(router, id, data) {
  const interfaceId = requireRouterOSId(id, 'Edit interface');
  const type = String(data.type || '').toLowerCase();

  if (type === 'vlan') {
    const payload = {
      '.id': interfaceId,
    };

    if (data.name !== undefined && data.name !== '') payload.name = data.name;
    if (data.mtu !== undefined && data.mtu !== '') payload.mtu = data.mtu;
    if (data.comment !== undefined) payload.comment = data.comment;

    if (data.interface !== undefined && data.interface !== '') {
      payload.interface = data.interface;
    }

    if (data['vlan-id'] !== undefined && data['vlan-id'] !== '') {
      payload['vlan-id'] = data['vlan-id'];
    }

    return await executeCommand(router, '/interface/vlan/set', payload);
  }

  if (type === 'bridge') {
    const payload = {
      '.id': interfaceId,
    };

    if (data.name !== undefined && data.name !== '') payload.name = data.name;
    if (data.mtu !== undefined && data.mtu !== '') payload.mtu = data.mtu;
    if (data.comment !== undefined) payload.comment = data.comment;

    return await executeCommand(router, '/interface/bridge/set', payload);
  }

  if (type === 'vxlan') {
    const payload = {
      '.id': interfaceId,
      ...cleanVxlanPayload(data),
    };

    delete payload.disabled;

    return await executeCommand(router, '/interface/vxlan/set', payload);
  }

  const payload = {
    '.id': interfaceId,
  };

  if (data.name !== undefined && data.name !== '') payload.name = data.name;
  if (data.mtu !== undefined && data.mtu !== '') payload.mtu = data.mtu;
  if (data.comment !== undefined) payload.comment = data.comment;

  return await executeCommand(router, '/interface/set', payload);
}

async function deleteInterface(router, id, type) {
  const interfaceId = requireRouterOSId(id, 'Interface delete');
  const normalizedType = String(type || '').toLowerCase();

  if (normalizedType === 'vlan') {
    return await executeCommand(router, '/interface/vlan/remove', {
      '.id': interfaceId,
    });
  }

  if (normalizedType === 'bridge') {
    return await executeCommand(router, '/interface/bridge/remove', {
      '.id': interfaceId,
    });
  }

  if (normalizedType === 'vxlan') {
    return await executeCommand(router, '/interface/vxlan/remove', {
      '.id': interfaceId,
    });
  }

  return await executeCommand(router, '/interface/remove', {
    '.id': interfaceId,
  });
}
async function getVxlanVteps(router) {
  return await executeCommand(router, '/interface/vxlan/vteps/print');
}

function cleanVtepPayload(data = {}) {
  const payload = {
    interface: data.interface,
    'remote-ip': data['remote-ip'] || data.remoteIp,
    comment: data.comment,
  };

  Object.keys(payload).forEach((key) => {
    if (
      payload[key] === undefined ||
      payload[key] === null ||
      String(payload[key]).trim() === ''
    ) {
      delete payload[key];
    }
  });

  return payload;
}

async function addVxlanVtep(router, data) {
  const payload = cleanVtepPayload(data);

  if (!payload.interface) {
    throw new Error('VTEP VXLAN interface is required');
  }

  if (!payload['remote-ip']) {
    throw new Error('VTEP remote IP is required');
  }

  return await executeCommand(router, '/interface/vxlan/vteps/add', payload);
}

async function editVxlanVtep(router, id, data) {
  const vtepId = requireRouterOSId(id, 'Edit VXLAN VTEP');

  const payload = {
    '.id': vtepId,
    ...cleanVtepPayload(data),
  };

  return await executeCommand(router, '/interface/vxlan/vteps/set', payload);
}

async function deleteVxlanVtep(router, id) {
  const vtepId = requireRouterOSId(id, 'Delete VXLAN VTEP');

  return await executeCommand(router, '/interface/vxlan/vteps/remove', {
    '.id': vtepId,
  });
}

// ================================
// PPP MODULE
// ================================

async function getPPPActive(router) {
  return await executeCommand(router, '/ppp/active/print');
}

function formatTrafficRate(bps) {
  const value = Number(bps || 0);

  if (!value) return '0kbps';

  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}mbps`;
  }

  return `${Math.round(value / 1000)}kbps`;
}

async function getPPPActiveTraffic(router, user) {
  const username = user.name;
  const service = user.service || 'pppoe';

  const possibleNames = [
    user.interface,
    `<${service}-${username}>`,
    `<pppoe-${username}>`,
    `<pptp-${username}>`,
    `<l2tp-${username}>`,
    `<sstp-${username}>`,
    `<ovpn-${username}>`,
    `<${username}>`,
    username,
  ].filter(Boolean);

  const interfaces = await executeCommand(router, '/interface/print');

  const matchedInterface = interfaces.find((iface) => {
    const ifaceName = iface.name || '';
    return (
      possibleNames.includes(ifaceName) ||
      ifaceName.toLowerCase().includes(String(username).toLowerCase())
    );
  });

  if (!matchedInterface?.name) {
    return {
      interface: null,
      uploadBps: 0,
      downloadBps: 0,
      uploadSpeed: '0kbps',
      downloadSpeed: '0kbps',
    };
  }

  const traffic = await executeCommand(router, '/interface/monitor-traffic', {
    interface: matchedInterface.name,
    once: '',
  });

  const row = Array.isArray(traffic) ? traffic[0] : traffic;

  const upload = Number(row?.['rx-bits-per-second'] || 0);
  const download = Number(row?.['tx-bits-per-second'] || 0);

  return {
    interface: matchedInterface.name,
    uploadBps: upload,
    downloadBps: download,
    uploadSpeed: formatTrafficRate(upload),
    downloadSpeed: formatTrafficRate(download),
  };
}

async function getPPPSecrets(router) {
  return await executeCommand(router, '/ppp/secret/print');
}

async function addPPPSecret(router, data) {
  const params = {};

  const allowedFields = [
    'name',
    'password',
    'service',
    'profile',
    'local-address',
    'remote-address',
    'routes',
    'limit-bytes-in',
    'limit-bytes-out',
    'comment',
    'disabled',
  ];

  for (const field of allowedFields) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== '') {
      params[field] = String(data[field]);
    }
  }

  return await executeCommand(router, '/ppp/secret/add', params);
}

async function editPPPSecret(router, id, data) {
  const params = {
    '.id': id,
  };

  const allowedFields = [
    'name',
    'password',
    'service',
    'profile',
    'local-address',
    'remote-address',
    'routes',
    'limit-bytes-in',
    'limit-bytes-out',
    'comment',
    'disabled',
  ];

  for (const field of allowedFields) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== '') {
      params[field] = String(data[field]);
    }
  }

  return await executeCommand(router, '/ppp/secret/set', params);
}

async function deletePPPSecret(router, id) {
  return await executeCommand(router, '/ppp/secret/remove', { '.id': id });
}

async function getPPPProfiles(router) {
  return await executeCommand(router, '/ppp/profile/print');
}

async function addPPPProfile(router, data) {
  const params = {};

  const allowedFields = [
    'name',
    'local-address',
    'remote-address',
    'rate-limit',
    'session-timeout',
    'idle-timeout',
    'only-one',
    'change-tcp-mss',
    'use-compression',
    'use-encryption',
    'use-ipv6',
    'use-mpls',
    'use-upnp',
    'dns-server',
    'wins-server',
    'address-list',
    'bridge',
    'bridge-horizon',
    'bridge-learning',
    'bridge-path-cost',
    'bridge-port-priority',
    'comment',
  ];

  for (const field of allowedFields) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== '') {
      params[field] = String(data[field]);
    }
  }

  return await executeCommand(router, '/ppp/profile/add', params);
}

async function editPPPProfile(router, id, data) {
  const params = {
    '.id': id,
  };

  const allowedFields = [
    'name',
    'local-address',
    'remote-address',
    'rate-limit',
    'session-timeout',
    'idle-timeout',
    'only-one',
    'change-tcp-mss',
    'use-compression',
    'use-encryption',
    'use-ipv6',
    'use-mpls',
    'use-upnp',
    'dns-server',
    'wins-server',
    'address-list',
    'bridge',
    'bridge-horizon',
    'bridge-learning',
    'bridge-path-cost',
    'bridge-port-priority',
    'comment',
  ];

  for (const field of allowedFields) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== '') {
      params[field] = String(data[field]);
    }
  }

  return await executeCommand(router, '/ppp/profile/set', params);
}

async function deletePPPProfile(router, id) {
  return await executeCommand(router, '/ppp/profile/remove', { '.id': id });
}

async function getPPPServers(router) {
  const [pptpResult, l2tpResult, pppoeResult] = await Promise.allSettled([
    executeCommand(router, '/interface/pptp-server/server/print'),
    executeCommand(router, '/interface/l2tp-server/server/print'),
    executeCommand(router, '/interface/pppoe-server/server/print'),
  ]);

  const pptp = pptpResult.status === 'fulfilled' ? (pptpResult.value[0] || {}) : {};
  const l2tp = l2tpResult.status === 'fulfilled' ? (l2tpResult.value[0] || {}) : {};
  const pppoe = pppoeResult.status === 'fulfilled' ? pppoeResult.value : [];

  return [
    { type: 'pptp', ...pptp },
    { type: 'l2tp', ...l2tp },
    ...pppoe.map(server => ({ type: 'pppoe', ...server })),
  ];
}

async function setPPPServer(router, type, data) {
  const payload = {
    enabled: data.enabled === true || data.enabled === 'true' ? 'yes' : 'no',
    'default-profile': data['default-profile'],
    authentication: data.authentication,
    'max-mtu': data['max-mtu'],
    'max-mru': data['max-mru'],
    'keepalive-timeout': data['keepalive-timeout'],
  };

  Object.keys(payload).forEach(key => {
    if (payload[key] === undefined || payload[key] === null || payload[key] === '') {
      delete payload[key];
    }
  });

  if (type === 'pptp') {
    return await executeCommand(router, '/interface/pptp-server/server/set', payload);
  }

  if (type === 'l2tp') {
    if (data['use-ipsec']) payload['use-ipsec'] = data['use-ipsec'];
    if (data['ipsec-secret']) payload['ipsec-secret'] = data['ipsec-secret'];

    return await executeCommand(router, '/interface/l2tp-server/server/set', payload);
  }

  throw new Error('Invalid PPP server type');
}

async function addPPPoEServer(router, data) {
  const payload = {
    'service-name': data['service-name'] || data.serviceName,
    interface: data.interface,
    disabled: data.disabled === true || data.disabled === 'true' || data.disabled === 'yes' ? 'yes' : 'no',
    'default-profile': data['default-profile'] || 'default',
    authentication: data.authentication,
    'max-mtu': data['max-mtu'],
    'max-mru': data['max-mru'],
    'keepalive-timeout': data['keepalive-timeout'],
    'one-session-per-host': data['one-session-per-host'],
  };

  Object.keys(payload).forEach(key => {
    if (payload[key] === undefined || payload[key] === null || payload[key] === '') {
      delete payload[key];
    }
  });

  return await executeCommand(router, '/interface/pppoe-server/server/add', payload);
}

async function editPPPoEServer(router, id, data) {
  requireRouterOSId(id, 'Edit PPPoE server');

  const payload = {
    '.id': id,
    'service-name': data['service-name'] || data.serviceName,
    interface: data.interface,
    disabled: data.disabled === true || data.disabled === 'true' || data.disabled === 'yes' ? 'yes' : 'no',
    'default-profile': data['default-profile'],
    authentication: data.authentication,
    'max-mtu': data['max-mtu'],
    'max-mru': data['max-mru'],
    'keepalive-timeout': data['keepalive-timeout'],
    'one-session-per-host': data['one-session-per-host'],
  };

  Object.keys(payload).forEach(key => {
    if (key !== '.id' && (payload[key] === undefined || payload[key] === null || payload[key] === '')) {
      delete payload[key];
    }
  });

  return await executeCommand(router, '/interface/pppoe-server/server/set', payload);
}

async function deletePPPoEServer(router, id) {
  requireRouterOSId(id, 'Delete PPPoE server');
  return await executeCommand(router, '/interface/pppoe-server/server/remove', { '.id': id });
}

async function disconnectPPPUser(router, id) {
  return await executeCommand(router, '/ppp/active/remove', {
    '.id': requireRouterOSId(id, 'PPP disconnect'),
  });
}
async function disconnectPPPByInterface(router, interfaceName) {
  if (!interfaceName) {
    throw new Error('Interface name required');
  }

  const activeUsers = await executeCommand(router, '/ppp/active/print');

  const cleanInterfaceName = String(interfaceName).replace(/[<>]/g, '').toLowerCase();

  const matchedUser = activeUsers.find(user => {
    const username = String(user.name || '').toLowerCase();
    const service = String(user.service || 'pppoe').toLowerCase();
    const activeInterface = String(user.interface || '').replace(/[<>]/g, '').toLowerCase();

    const possibleNames = [
      username,
      `${service}-${username}`,
      `pppoe-${username}`,
      `pptp-${username}`,
      `l2tp-${username}`,
      `sstp-${username}`,
      `ovpn-${username}`,
      activeInterface,
    ].filter(Boolean);

    return (
      possibleNames.includes(cleanInterfaceName) ||
      cleanInterfaceName.includes(username) ||
      activeInterface === cleanInterfaceName
    );
  });

  if (!matchedUser?.['.id']) {
    throw new Error(`No active PPP user found for interface ${interfaceName}`);
  }

  await executeCommand(router, '/ppp/active/remove', {
    '.id': matchedUser['.id'],
  });

  return matchedUser;
}
// ================================
// FIREWALL
// ================================

async function getFirewallFilter(router) {
  return await executeCommand(router, '/ip/firewall/filter/print');
}

async function addFirewallFilter(router, data) {
  return await executeCommand(router, '/ip/firewall/filter/add', data);
}

async function editFirewallFilter(router, id, data) {
  return await executeCommand(router, '/ip/firewall/filter/set', { '.id': id, ...data });
}

async function deleteFirewallFilter(router, id) {
  return await executeCommand(router, '/ip/firewall/filter/remove', { '.id': id });
}

async function getFirewallNAT(router) {
  return await executeCommand(router, '/ip/firewall/nat/print');
}

async function addFirewallNAT(router, data) {
  return await executeCommand(router, '/ip/firewall/nat/add', data);
}

async function editFirewallNAT(router, id, data) {
  const natId = requireRouterOSId(id, 'Edit NAT rule');

  const unsetFields = [];
  const payload = {
    '.id': natId,
  };

  Object.entries(data || {}).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    const text = String(value).trim();

    if (text === '') {
      unsetFields.push(key);
      return;
    }

    payload[key] = text;
  });

  for (const field of unsetFields) {
    await executeCommand(router, '/ip/firewall/nat/unset', {
      '.id': natId,
      'value-name': field,
    });
  }

  if (Object.keys(payload).length > 1) {
    return await executeCommand(router, '/ip/firewall/nat/set', payload);
  }

  return true;
}

async function deleteFirewallNAT(router, id) {
  return await executeCommand(router, '/ip/firewall/nat/remove', { '.id': id });
}

async function getFirewallMangle(router) {
  return await executeCommand(router, '/ip/firewall/mangle/print');
}

// ================================
// DHCP
// ================================

async function getDHCPServers(router) {
  return await executeCommand(router, '/ip/dhcp-server/print');
}

async function getDHCPLeases(router) {
  return await executeCommand(router, '/ip/dhcp-server/lease/print');
}

async function addDHCPLease(router, data) {
  return await executeCommand(router, '/ip/dhcp-server/lease/add', data);
}

async function deleteDHCPLease(router, id) {
  return await executeCommand(router, '/ip/dhcp-server/lease/remove', { '.id': id });
}

async function getDHCPNetworks(router) {
  return await executeCommand(router, '/ip/dhcp-server/network/print');
}

// ================================
// IP POOLS
// ================================

async function getIPPools(router) {
  return await executeCommand(router, '/ip/pool/print');
}

async function addIPPool(router, data) {
  return await executeCommand(router, '/ip/pool/add', data);
}

async function editIPPool(router, id, data) {
  return await executeCommand(router, '/ip/pool/set', { '.id': id, ...data });
}

async function deleteIPPool(router, id) {
  return await executeCommand(router, '/ip/pool/remove', { '.id': id });
}

// ================================
// SYSTEM LOGS
// ================================

async function getSystemLogs(router, params = {}) {
  const query = [];
  if (params.topics) query.push(`?topics~"${params.topics}"`);
  return await executeCommand(router, '/log/print');
}

// ================================
// TOOLS
// ================================

function parsePingTimeMs(value) {
  if (value === undefined || value === null || value === '') return 0;

  const text = String(value).toLowerCase();

  if (text.includes('ms')) {
    const [msPart, afterMs] = text.split('ms');
    const ms = parseFloat(msPart.replace(/[^\d.]/g, '')) || 0;
    const us = afterMs?.includes('us')
      ? (parseFloat(afterMs.replace(/[^\d.]/g, '')) || 0) / 1000
      : 0;

    return ms + us;
  }

  if (text.includes('us')) {
    return (parseFloat(text.replace(/[^\d.]/g, '')) || 0) / 1000;
  }

  if (/^\d+:\d+:\d+(\.\d+)?$/.test(text)) {
    const parts = text.split(':');
    const hours = Number(parts[0] || 0);
    const minutes = Number(parts[1] || 0);
    const seconds = Number(parts[2] || 0);
    return (hours * 3600 + minutes * 60 + seconds) * 1000;
  }

  return parseFloat(text.replace(/[^\d.]/g, '')) || 0;
}

function isPingReply(row) {
  if (!row) return false;

  const status = String(row.status || row.error || row.message || '').toLowerCase();

  if (
    status.includes('timeout') ||
    status.includes('failed') ||
    status.includes('unreachable') ||
    status.includes('no-response') ||
    status.includes('no response') ||
    status.includes('timed out') ||
    status.includes('packet rejected')
  ) {
    return false;
  }

  return parsePingTimeMs(row.time || row['time'] || row['current'] || row.current) > 0;
}

async function pingTool(router, address, count = 4) {
  const requestedCount = Number(count) || 4;

  const result = await executeCommand(router, '/ping', {
    address,
    count: String(requestedCount),
  });

  const rows = Array.isArray(result) ? result : result ? [result] : [];

  const hasSummary = rows.some(row =>
    row?.sent !== undefined ||
    row?.received !== undefined ||
    row?.['packet-loss'] !== undefined ||
    row?.packetLoss !== undefined ||
    row?.loss !== undefined
  );

  if (hasSummary) {
    return rows;
  }

  const replyRows = rows.filter(isPingReply);
  const received = replyRows.length;
  const lost = Math.max(requestedCount - received, 0);
  const loss = requestedCount > 0 ? Math.round((lost / requestedCount) * 100) : 0;

  const times = replyRows
    .map(row => parsePingTimeMs(row.time || row['time'] || row['current'] || row.current))
    .filter(ms => ms > 0);

  const avgMs = times.length
    ? times.reduce((sum, ms) => sum + ms, 0) / times.length
    : 0;

  const maxMs = times.length ? Math.max(...times) : 0;
  const currentMs = times.length ? times[times.length - 1] : 0;

  return [
    ...rows,
    {
      sent: requestedCount,
      received,
      lost,
      'packet-loss': `${loss}%`,
      'avg-rtt': avgMs ? `${avgMs.toFixed(2)}ms` : '',
      'max-rtt': maxMs ? `${maxMs.toFixed(2)}ms` : '',
      'current-rtt': currentMs ? `${currentMs.toFixed(2)}ms` : '',
      address,
      summary: true,
    },
  ];
}

async function tracerouteTool(router, address) {
  return await executeCommand(router, '/tool/traceroute', {
    address,
    count: '1',
  });
}

async function dnsLookup(router, name) {
  const domain = String(name || '').trim();

  if (!domain) {
    throw new Error('Domain name is required');
  }

  // Force RouterOS to resolve the domain and put it in DNS cache
  await executeCommand(router, '/ping', {
    address: domain,
    count: '1',
  }).catch(() => { });

  const cache = await executeCommand(router, '/ip/dns/cache/print', {});
  const rows = Array.isArray(cache) ? cache : [];

  const matched = rows.filter((item) => {
    const itemName = String(item.name || '').toLowerCase();
    const itemAddress = String(item.address || item.data || '').trim();

    return (
      itemAddress &&
      (itemName === domain.toLowerCase() ||
        itemName.includes(domain.toLowerCase()))
    );
  });

  return matched.map((item) => ({
    name: item.name || domain,
    address: item.address || item.data || '',
    ttl: item.ttl || '',
    type: item.type || 'A',
  }));
}

// ================================
// SYSTEM USERS
// ================================

async function getSystemUsers(router) {
  return await executeCommand(router, '/user/print');
}

async function addSystemUser(router, data) {
  return await executeCommand(router, '/user/add', data);
}

async function deleteSystemUser(router, id) {
  return await executeCommand(router, '/user/remove', { '.id': id });
}

// ================================
// SYSTEM ACTIONS
// ================================

async function rebootRouter(router) {
  return await executeCommand(router, '/system/reboot');
}

async function testConnection(router) {
  try {
    await getSystemIdentity(router);
    return true;
  } catch {
    return false;
  }
}

async function getActiveRoutes(router) {
  const routes = await executeCommand(router, '/ip/route/print');

  const activeRoutes = routes.filter(route =>
    route.active === 'true' ||
    route.active === true ||
    route['routing-table'] === 'main'
  );

  const staticRoutes = activeRoutes.filter(route =>
    route.static === 'true' ||
    route.static === true ||
    route.protocol === 'static'
  ).length;

  const bgpRoutes = activeRoutes.filter(route =>
    route.bgp === 'true' ||
    route.bgp === true ||
    route.protocol === 'bgp'
  ).length;

  const ospfRoutes = activeRoutes.filter(route =>
    route.ospf === 'true' ||
    route.ospf === true ||
    route.protocol === 'ospf'
  ).length;

  const dacRoutes = activeRoutes.filter(route => {
    const flags = String(route.flags || '').toUpperCase();
    const protocol = String(route.protocol || '').toLowerCase();

    const isDynamic =
      route.dynamic === 'true' ||
      route.dynamic === true ||
      flags.includes('D');

    const isConnected =
      route.connect === 'true' ||
      route.connect === true ||
      protocol === 'connected' ||
      flags.includes('C');

    return isDynamic && isConnected;
  }).length;

  return {
    total: activeRoutes.length,
    static: staticRoutes,
    bgp: bgpRoutes,
    ospf: ospfRoutes,
    dac: dacRoutes,
  };
}

async function getSystemClock(router) {
  const result = await executeCommand(router, '/system/clock/print');
  return result[0] || {};
}

async function getNtpServers(router) {
  try {
    const servers = await executeCommand(router, '/system/ntp/client/servers/print');

    if (Array.isArray(servers) && servers.length > 0) {
      return servers.map(s => s.address || s.name || s.server).filter(Boolean);
    }
  } catch (err) {
    // fallback for RouterOS v6
  }

  try {
    const client = await executeCommand(router, '/system/ntp/client/print');
    const row = Array.isArray(client) ? client[0] : client;

    return [
      row?.['primary-ntp'],
      row?.['secondary-ntp'],
      row?.server,
      row?.servers,
    ]
      .filter(Boolean)
      .flatMap(v => String(v).split(',').map(x => x.trim()))
      .filter(Boolean);
  } catch (err) {
    return [];
  }
}
// ================================
// EXTRA - ROUTER PORTS
// ================================
async function getRouterServices(router) {
  return await executeCommand(router, '/ip/service/print');
}

async function editRouterService(router, id, data) {
  requireRouterOSId(id, 'Edit router service');

  const payload = {};

  ['port', 'address', 'certificate', 'disabled'].forEach((key) => {
    if (data[key] !== undefined && data[key] !== null && String(data[key]).trim() !== '') {
      payload[key] = String(data[key]).trim();
    }
  });

  return await executeCommand(router, '/ip/service/set', {
    '.id': id,
    ...payload,
  });
}

async function setRouterServiceEnabled(router, id, enabled) {
  requireRouterOSId(id, 'Toggle router service');

  return await executeCommand(router, '/ip/service/set', {
    '.id': id,
    disabled: enabled ? 'no' : 'yes',
  });
}

// ================================
// EXTRA - SIMPLE QUEUES
// ================================
async function getSimpleQueues(router) {
  return await executeCommand(router, '/queue/simple/print');
}

async function addSimpleQueue(router, data) {
  return await executeCommand(router, '/queue/simple/add', data);
}

async function editSimpleQueue(router, id, data) {
  requireRouterOSId(id, 'Edit simple queue');

  return await executeCommand(router, '/queue/simple/set', {
    '.id': id,
    ...data,
  });
}

async function setSimpleQueueEnabled(router, id, enabled) {
  requireRouterOSId(id, 'Toggle simple queue');

  return await executeCommand(router, '/queue/simple/set', {
    '.id': id,
    disabled: enabled ? 'no' : 'yes',
  });
}

async function deleteSimpleQueue(router, id) {
  requireRouterOSId(id, 'Delete simple queue');

  return await executeCommand(router, '/queue/simple/remove', {
    '.id': id,
  });
}

function splitQueueRate(rate) {
  if (!rate) {
    return {
      upload: '0 bps',
      download: '0 bps',
    };
  }

  const parts = String(rate).split('/');

  return {
    upload: parts[0] || '0 bps',
    download: parts[1] || parts[0] || '0 bps',
  };
}
async function getAllSimpleQueueTraffic(router) {
  const rows = await executeCommand(router, "/queue/simple/print", {
    ".proplist": ".id,name,rate",
  });

  return rows.map((item) => {
    const rate = splitQueueRate(item.rate);

    return {
      id: item[".id"],
      name: item.name,
      upload: rate.upload,
      download: rate.download,
      rate: item.rate || "0/0",
    };
  });
}

async function getSimpleQueueTraffic(router, id) {
  requireRouterOSId(id, 'Get simple queue traffic');

  const rows = await executeCommand(router, '/queue/simple/print', {
    '.proplist': '.id,name,rate,bytes,total-bytes,packet-rate,queued-bytes',
  });

  const item = rows.find((row) => row['.id'] === id) || {};
  const rate = splitQueueRate(item.rate);

  return {
    id,
    name: item.name,
    upload: rate.upload,
    download: rate.download,
    rate: item.rate || '0/0',
    bytes: item.bytes || '',
    totalBytes: item['total-bytes'] || '',
    packetRate: item['packet-rate'] || '',
  };
}

// ================================
// EXTRA - QUEUE TYPES
// ================================
// ================================
// EXTRA - QUEUE TYPES
// ================================
async function getQueueTypes(router) {
  return await executeCommand(router, '/queue/type/print');
}

function cleanQueueTypePayload(data = {}) {
  const payload = {
    name: data.name,
    kind: data.kind,
    'pcq-rate': data['pcq-rate'],
    'pcq-limit': data['pcq-limit'],
    'pcq-total-limit': data['pcq-total-limit'],
    'pcq-classifier': data['pcq-classifier'],
  };

  Object.keys(payload).forEach((key) => {
    if (
      payload[key] === undefined ||
      payload[key] === null ||
      String(payload[key]).trim() === ''
    ) {
      delete payload[key];
    }
  });

  return payload;
}

async function addQueueType(router, data) {
  const payload = cleanQueueTypePayload(data);

  return await executeCommand(router, '/queue/type/add', payload);
}

async function editQueueType(router, id, data) {
  requireRouterOSId(id, 'Edit queue type');

  const payload = {
    '.id': id,
    ...cleanQueueTypePayload(data),
  };

  return await executeCommand(router, '/queue/type/set', payload);
}

async function deleteQueueType(router, id) {
  requireRouterOSId(id, 'Delete queue type');

  return await executeCommand(router, '/queue/type/remove', {
    '.id': id,
  });
}
module.exports = {
  getConnection,
  disconnect,
  executeCommand,
  testConnection,

  // System
  getRouterInfo,
  getSystemResource,
  getSystemIdentity,
  getSystemHealth,
  rebootRouter,
  getActiveRoutes,
  getSystemClock,
  getNtpServers,

  // Interfaces
  getInterfaces,
  getInterfaceTraffic,
  setInterfaceEnabled,
  addInterface,
  editInterface,
  deleteInterface,
  getVxlanVteps,
  addVxlanVtep,
  editVxlanVtep,
  deleteVxlanVtep,

  // PPP
  getPPPActive,
  getPPPActiveTraffic,
  getPPPSecrets,
  addPPPSecret,
  editPPPSecret,
  deletePPPSecret,
  getPPPProfiles,
  addPPPProfile,
  editPPPProfile,
  deletePPPProfile,
  getPPPServers,
  setPPPServer,
  disconnectPPPUser,
  disconnectPPPByInterface,
  addPPPoEServer,
  editPPPoEServer,
  deletePPPoEServer,

  // Firewall
  getFirewallFilter,
  addFirewallFilter,
  editFirewallFilter,
  deleteFirewallFilter,
  getFirewallNAT,
  addFirewallNAT,
  editFirewallNAT,
  deleteFirewallNAT,
  getFirewallMangle,
  getRouterServices,
  editRouterService,
  setRouterServiceEnabled,
  getSimpleQueues,
  addSimpleQueue,
  editSimpleQueue,
  setSimpleQueueEnabled,
  deleteSimpleQueue,
  getSimpleQueueTraffic,
  getQueueTypes,
  addQueueType,
  editQueueType,
  deleteQueueType,
  getAllSimpleQueueTraffic,

  // DHCP
  getDHCPServers,
  getDHCPLeases,
  addDHCPLease,
  deleteDHCPLease,
  getDHCPNetworks,

  // Pools
  getIPPools,
  addIPPool,
  editIPPool,
  deleteIPPool,

  // Logs
  getSystemLogs,

  // Tools
  pingTool,
  tracerouteTool,
  dnsLookup,

  // Users
  getSystemUsers,
  addSystemUser,
  deleteSystemUser,
};