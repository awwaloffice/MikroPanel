/**
 * Router Controller
 * Local JSON router management
 */

const { v4: uuidv4 } = require('uuid');
const mikrotik = require('../services/mikrotik');
const zlib = require('zlib');
const logger = require('../utils/logger');
const {
  ensureDB,
  readDB,
  writeDB,
  addAuditLog,
  getRouterMetricsData,
  saveRouterMetricsData,
  now,
} = require('../config/localStore');

/**
 * Remove router password before sending to frontend
 */
function safeRouter(router, includeUsername = false) {
  if (!router) return null;

  const data = {
    id: router.id,
    name: router.name,
    ip_address: router.ip_address,
    api_port: router.api_port,
    description: router.description,
    group_tag: router.group_tag,
    identity: router.identity,
    model: router.model,
    ros_version: router.ros_version,
    board_name: router.board_name,
    status: router.status,
    last_seen: router.last_seen,
    last_connected: router.last_connected,
    is_active: router.is_active,
    created_at: router.created_at,
    updated_at: router.updated_at,
  };

  if (includeUsername) {
    data.api_username = router.api_username;
  }

  return data;
}

/**
 * GET /api/routers
 */
const getRouters = async (req, res) => {
  try {
    ensureDB();

    const { search, group, status, page = 1, limit = 50 } = req.query;

    const db = readDB();

    let routers = [...db.routers];

    if (search) {
      const keyword = String(search).toLowerCase();

      routers = routers.filter(
        (router) =>
          String(router.name || '').toLowerCase().includes(keyword) ||
          String(router.ip_address || '').toLowerCase().includes(keyword)
      );
    }

    if (group) {
      routers = routers.filter((router) => router.group_tag === group);
    }

    if (status) {
      routers = routers.filter((router) => router.status === status);
    }

    routers.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

    const pageNumber = parseInt(page, 10) || 1;
    const limitNumber = parseInt(limit, 10) || 50;
    const offset = (pageNumber - 1) * limitNumber;

    const pagedRouters = routers.slice(offset, offset + limitNumber);

    res.json({
      routers: pagedRouters.map((router) => safeRouter(router)),
      total: routers.length,
      page: pageNumber,
      limit: limitNumber,
    });
  } catch (err) {
    logger.error('Get routers error:', err);
    res.status(500).json({ error: 'Failed to fetch routers' });
  }
};

/**
 * GET /api/routers/:id
 */
const getRouter = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.id);

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    res.json(safeRouter(router, true));
  } catch (err) {
    logger.error('Get router error:', err);
    res.status(500).json({ error: 'Failed to fetch router' });
  }
};

/**
 * POST /api/routers
 */
const createRouter = async (req, res) => {
  try {
    ensureDB();

    const {
      name,
      ip_address,
      api_port = 8728,
      api_username,
      api_password,
      description,
      group_tag,
    } = req.body;

    if (!name || !ip_address || !api_username || !api_password) {
      return res.status(400).json({
        error: 'Name, IP, username and password are required',
      });
    }

    const db = readDB();

    const duplicate = db.routers.find(
      (router) =>
        String(router.name || '').toLowerCase() === String(name).toLowerCase() ||
        router.ip_address === ip_address
    );

    if (duplicate) {
      return res.status(409).json({
        error: 'Router with same name or IP already exists',
      });
    }

    const router = {
      id: uuidv4(),
      name,
      ip_address,
      api_port: parseInt(api_port, 10) || 8728,
      api_username,
      api_password,
      description: description || '',
      group_tag: group_tag || '',
      identity: null,
      model: null,
      ros_version: null,
      board_name: null,
      is_active: true,
      last_seen: null,
      last_connected: null,
      status: 'offline',
      created_at: now(),
      updated_at: now(),
    };

    db.routers.push(router);
    writeDB(db);

    addAuditLog({
      user_id: req.user?.id || null,
      router_id: router.id,
      action: 'create_router',
      module: 'routers',
      details: { name, ip_address },
    });

    res.status(201).json(safeRouter(router, true));
  } catch (err) {
    logger.error('Create router error:', err);
    res.status(500).json({ error: 'Failed to create router' });
  }
};

/**
 * PUT /api/routers/:id
 */
const updateRouter = async (req, res) => {
  try {
    ensureDB();

    const {
      name,
      ip_address,
      api_port,
      api_username,
      api_password,
      description,
      group_tag,
      is_active,
    } = req.body;

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.id);

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    if (name !== undefined) router.name = name;
    if (ip_address !== undefined) router.ip_address = ip_address;
    if (api_port !== undefined) router.api_port = parseInt(api_port, 10) || 8728;
    if (api_username !== undefined) router.api_username = api_username;
    if (api_password !== undefined && api_password !== '') {
      router.api_password = api_password;
    }
    if (description !== undefined) router.description = description;
    if (group_tag !== undefined) router.group_tag = group_tag;
    if (is_active !== undefined) router.is_active = is_active;

    router.updated_at = now();

    writeDB(db);

    addAuditLog({
      user_id: req.user?.id || null,
      router_id: router.id,
      action: 'update_router',
      module: 'routers',
      details: { name: router.name, ip_address: router.ip_address },
    });

    res.json(safeRouter(router, true));
  } catch (err) {
    logger.error('Update router error:', err);
    res.status(500).json({ error: 'Failed to update router' });
  }
};

/**
 * DELETE /api/routers/:id
 */
const deleteRouter = async (req, res) => {
  const routerId = req.params.id;

  try {
    ensureDB();

    await mikrotik.disconnect(routerId).catch(() => { });

    const db = readDB();

    const routerIndex = db.routers.findIndex((item) => item.id === routerId);

    if (routerIndex === -1) {
      return res.status(404).json({ error: 'Router not found' });
    }

    const router = db.routers[routerIndex];

    db.routers.splice(routerIndex, 1);

    db.user_router_permissions = db.user_router_permissions.filter(
      (item) => item.router_id !== routerId
    );

    db.user_module_permissions = db.user_module_permissions.filter(
      (item) => item.router_id !== routerId
    );

    const routerMetrics = getRouterMetricsData().filter(
      (item) => item.router_id !== routerId
    );

    saveRouterMetricsData(routerMetrics);

    db.backup_files = db.backup_files.filter(
      (item) => item.router_id !== routerId
    );

    db.scheduled_backups = db.scheduled_backups.filter(
      (item) => item.router_id !== routerId
    );

    db.notifications = db.notifications.filter(
      (item) => item.router_id !== routerId
    );

    writeDB(db);

    res.json({
      success: true,
      message: `Router "${router.name}" deleted`,
    });
  } catch (err) {
    logger.error('Delete router error:', err);

    res.status(500).json({
      error: err.message || 'Failed to delete router',
    });
  }
};

/**
 * POST /api/routers/:id/connect
 */
const connectRouter = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.id);

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    const info = await mikrotik.getRouterInfo(router);
    const resource = info.resource || {};
    const identity = info.identity || {};

    router.identity = identity.name || null;
    router.model = resource['board-name'] || resource.platform || null;
    router.ros_version = resource.version || null;
    router.board_name = resource['board-name'] || null;
    router.status = 'online';
    router.last_seen = now();
    router.last_connected = now();
    router.updated_at = now();

    writeDB(db);

    res.json({ success: true, identity, resource });
  } catch (err) {
    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.id);

    if (router) {
      router.status = 'offline';
      router.updated_at = now();
      writeDB(db);
    }

    logger.error('Connect router error:', err);
    res.status(503).json({ error: `Connection failed: ${err.message}` });
  }
};

/**
 * POST /api/routers/:id/disconnect
 */
const disconnectRouter = async (req, res) => {
  try {
    ensureDB();

    await mikrotik.disconnect(req.params.id);

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.id);

    if (router) {
      router.status = 'offline';
      router.updated_at = now();
      writeDB(db);
    }

    res.json({ success: true });
  } catch (err) {
    logger.error('Disconnect router error:', err);
    res.status(500).json({ error: 'Disconnect failed' });
  }
};

/**
 * POST /api/routers/:id/reboot
 */
const rebootRouter = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.id);

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    await mikrotik.rebootRouter(router);

    addAuditLog({
      user_id: req.user?.id || null,
      router_id: router.id,
      action: 'reboot',
      module: 'system',
    });

    res.json({ success: true, message: 'Router rebooting...' });
  } catch (err) {
    logger.error('Reboot router error:', err);
    res.status(500).json({ error: `Reboot failed: ${err.message}` });
  }
};

function tokenizeRouterCommand(input) {
  const tokens = [];
  let current = '';
  let quote = null;
  let escaping = false;

  for (const char of String(input || '').trim()) {
    if (escaping) {
      current += char;
      escaping = false;
      continue;
    }

    if (char === '\\') {
      escaping = true;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }

    current += char;
  }

  if (current) tokens.push(current);
  return tokens;
}

function parseRouterOSCommand(input) {
  const tokens = tokenizeRouterCommand(input);

  if (tokens.length === 0) {
    throw new Error('Command required');
  }

  const pathParts = [];
  const params = {};
  let paramsStarted = false;

  for (const token of tokens) {
    const isParam = token.includes('=') || token.startsWith('?');

    if (!paramsStarted && !isParam) {
      token
        .split('/')
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((part) => pathParts.push(part));
      continue;
    }

    paramsStarted = true;

    if (token.includes('=')) {
      const index = token.indexOf('=');
      const key = token.slice(0, index).trim();
      const value = token.slice(index + 1);

      if (key) params[key] = value;
      continue;
    }

    if (token.startsWith('?')) {
      params[token] = '';
      continue;
    }

    params[token] = '';
  }

  if (pathParts.length === 0) {
    throw new Error('Invalid command path');
  }

  // Support MikroTik terminal style:
  // /ip service disable telnet
  // /ip service set telnet disabled=yes
  // RouterOS API needs:
  // /ip/service/disable { numbers: "telnet" }
  const actionWords = new Set([
    'enable',
    'disable',
    'remove',
    'delete',
    'set',
    'unset',
    'reset',
    'run',
    'start',
    'stop',
  ]);

  if (
    Object.prototype.hasOwnProperty.call(params, 'numbers') === false &&
    pathParts.length >= 3
  ) {
    const maybeTarget = pathParts[pathParts.length - 1];
    const maybeAction = pathParts[pathParts.length - 2];

    if (actionWords.has(String(maybeAction || '').toLowerCase())) {
      pathParts.pop();
      params.numbers = maybeTarget;
    }
  }

  return {
    apiCommand: `/${pathParts.join('/')}`,
    params,
  };
}

/**
 * POST /api/routers/:id/tools/raw-terminal
 * Superadmin only. Runs any RouterOS API command on a router.
 */
const rawTerminal = async (req, res) => {
  try {
    ensureDB();

    if (req.user?.role !== 'superadmin') {
      return res.status(403).json({ error: 'Only superadmin can run raw terminal commands' });
    }

    const { command, confirmDanger } = req.body;

    if (!command || !String(command).trim()) {
      return res.status(400).json({ error: 'Command required' });
    }

    if (!confirmDanger) {
      return res.status(400).json({
        error: 'Please confirm that you understand this command can change or remove router configuration',
      });
    }

    const db = readDB();
    const routerId = req.params.id || req.params.routerId;
    const router = db.routers.find((item) => item.id === routerId);

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    const parsed = parseRouterOSCommand(command);
    const output = await mikrotik.executeCommand(router, parsed.apiCommand, parsed.params);

    addAuditLog({
      user_id: req.user?.id || null,
      router_id: router.id,
      action: 'raw_terminal_command',
      module: 'batch-terminal',
      ip_address: req.ip,
      user_agent: req.headers['user-agent'],
      details: {
        router: router.name,
        command,
        apiCommand: parsed.apiCommand,
        params: parsed.params,
        success: true,
      },
    });

    res.json({
      success: true,
      command,
      apiCommand: parsed.apiCommand,
      params: parsed.params,
      output,
    });
  } catch (err) {
    try {
      const db = readDB();
      const router = db.routers.find((item) => item.id === req.params.id);

      addAuditLog({
        user_id: req.user?.id || null,
        router_id: router?.id || req.params.id,
        action: 'raw_terminal_failed',
        module: 'batch-terminal',
        ip_address: req.ip,
        user_agent: req.headers['user-agent'],
        details: {
          router: router?.name || req.params.id,
          command: req.body?.command || '',
          success: false,
          error: err.message,
        },
      });
    } catch {}

    logger.error('Raw terminal command error:', err);
    res.status(503).json({ error: err.message || 'Raw terminal command failed' });
  }
};

/**
 * GET /api/routers/:routerId/dashboard
 */
const getDashboard = async (req, res) => {
  try {
    ensureDB();

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.routerId);

    if (!router) {
      return res.status(404).json({ error: 'Router not found' });
    }

    const [resource, health, pppActive] = await Promise.allSettled([
      mikrotik.getSystemResource(router),
      mikrotik.getSystemHealth(router),
      mikrotik.getPPPActive(router),
    ]);

    const resourceData = resource.status === 'fulfilled' ? resource.value : {};
    const healthData = health.status === 'fulfilled' ? health.value : {};
    const pppData = pppActive.status === 'fulfilled' ? pppActive.value : [];

    const parseUptime = (str = '') => {
      const m = str.match(
        /(?:(\d+)w)?(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/
      );

      if (!m) return 0;

      return (
        (parseInt(m[1] || 0, 10) * 7 + parseInt(m[2] || 0, 10)) * 24 * 3600 +
        parseInt(m[3] || 0, 10) * 3600 +
        parseInt(m[4] || 0, 10) * 60 +
        parseInt(m[5] || 0, 10)
      );
    };

    const dashboard = {
      identity: router.identity || router.name,
      model: router.model,
      rosVersion: router.ros_version,
      uptime: resourceData.uptime || '0s',
      uptimeSeconds: parseUptime(resourceData.uptime),
      cpu: {
        load: parseInt(resourceData['cpu-load'], 10) || 0,
        count: parseInt(resourceData['cpu-count'], 10) || 1,
        frequency: resourceData['cpu-frequency'] || 'N/A',
      },
      memory: {
        total: parseInt(resourceData['total-memory'], 10) || 0,
        free: parseInt(resourceData['free-memory'], 10) || 0,
        used:
          (parseInt(resourceData['total-memory'], 10) || 0) -
          (parseInt(resourceData['free-memory'], 10) || 0),
      },
      disk: {
        total: parseInt(resourceData['total-hdd-space'], 10) || 0,
        free: parseInt(resourceData['free-hdd-space'], 10) || 0,
        used:
          (parseInt(resourceData['total-hdd-space'], 10) || 0) -
          (parseInt(resourceData['free-hdd-space'], 10) || 0),
      },
      health: {
        temperature:
          healthData.temperature || healthData['cpu-temperature'] || null,
        voltage: healthData.voltage || null,
        fanSpeed: healthData['fan1-speed'] || null,
      },
      pppActiveCount: pppData.length,
    };

    const routerMetrics = getRouterMetricsData();

    routerMetrics.push({
      id: uuidv4(),
      router_id: router.id,
      cpu_load: dashboard.cpu.load,
      memory_used: dashboard.memory.used,
      memory_total: dashboard.memory.total,
      disk_used: dashboard.disk.used,
      disk_total: dashboard.disk.total,
      uptime_seconds: dashboard.uptimeSeconds,
      temperature: dashboard.health.temperature
        ? parseFloat(dashboard.health.temperature)
        : null,
      voltage: dashboard.health.voltage
        ? parseFloat(dashboard.health.voltage)
        : null,
      ppp_active_count: dashboard.pppActiveCount,
      rx_bytes: 0,
      tx_bytes: 0,
      recorded_at: now(),
    });

    saveRouterMetricsData(routerMetrics);

    router.last_seen = now();
    router.status = 'online';
    router.updated_at = now();

    writeDB(db);

    res.json(dashboard);
  } catch (err) {
    logger.error('Dashboard error:', err);

    const db = readDB();
    const router = db.routers.find((item) => item.id === req.params.routerId);

    if (router) {
      router.status = 'offline';
      router.updated_at = now();
      writeDB(db);

      return res.json({
        identity: router.identity || router.name || 'Unknown',
        model: router.model || 'Unknown',
        rosVersion: router.ros_version || 'Unknown',
        uptime: '0s',
        uptimeSeconds: 0,
        status: 'offline',
        error: err.message,
        cpu: {
          load: 0,
          count: 1,
          frequency: 'N/A',
        },
        memory: {
          total: 0,
          free: 0,
          used: 0,
        },
        disk: {
          total: 0,
          free: 0,
          used: 0,
        },
        health: {
          temperature: null,
          voltage: null,
          fanSpeed: null,
        },
        pppActiveCount: 0,
      });
    }

    return res.status(404).json({
      error: 'Router not found',
    });
  }
};

/**
 * GET /api/routers/:routerId/metrics/history
 */
const getMetricsHistory = async (req, res) => {
  try {
    ensureDB();

    const { minutes = 60 } = req.query;
    const since = Date.now() - parseInt(minutes, 10) * 60 * 1000;

    const routerMetrics = getRouterMetricsData();

    const rows = routerMetrics
      .filter(
        (item) =>
          item.router_id === req.params.routerId &&
          new Date(item.recorded_at).getTime() > since
      )
      .sort(
        (a, b) =>
          new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
      )
      .map((item) => ({
        cpu_load: item.cpu_load,
        memory_used: item.memory_used,
        memory_total: item.memory_total,
        ppp_active_count: item.ppp_active_count,
        rx_bytes: item.rx_bytes,
        tx_bytes: item.tx_bytes,
        recorded_at: item.recorded_at,
      }));

    res.json(rows);
  } catch (err) {
    logger.error('Get metrics history error:', err);
    res.status(500).json({ error: 'Failed to fetch metrics history' });
  }
};


function decodeXmlEntities(value = '') {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function parseCSVText(text = '') {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  const data = String(text || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < data.length; i++) {
    const char = data[i];
    const next = data[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && (char === ',' || char === '\t')) {
      row.push(cell.trim());
      cell = '';
      continue;
    }

    if (!inQuotes && (char === '\n' || char === '\r')) {
      if (char === '\r' && next === '\n') i++;
      row.push(cell.trim());
      cell = '';

      if (row.some((item) => String(item || '').trim() !== '')) {
        rows.push(row);
      }

      row = [];
      continue;
    }

    cell += char;
  }

  row.push(cell.trim());

  if (row.some((item) => String(item || '').trim() !== '')) {
    rows.push(row);
  }

  return rows;
}

function columnLettersToIndex(letters = '') {
  let index = 0;

  for (const char of String(letters || '').toUpperCase()) {
    index = index * 26 + (char.charCodeAt(0) - 64);
  }

  return index - 1;
}

function readZipEntries(buffer) {
  const entries = {};
  let eocdOffset = -1;

  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 66000); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX file');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  let centralOffset = buffer.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < totalEntries; i++) {
    if (buffer.readUInt32LE(centralOffset) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(centralOffset + 10);
    const compressedSize = buffer.readUInt32LE(centralOffset + 20);
    const fileNameLength = buffer.readUInt16LE(centralOffset + 28);
    const extraLength = buffer.readUInt16LE(centralOffset + 30);
    const commentLength = buffer.readUInt16LE(centralOffset + 32);
    const localOffset = buffer.readUInt32LE(centralOffset + 42);
    const name = buffer
      .slice(centralOffset + 46, centralOffset + 46 + fileNameLength)
      .toString('utf8');

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.slice(dataStart, dataStart + compressedSize);

    let content;

    if (method === 0) {
      content = compressed;
    } else if (method === 8) {
      content = zlib.inflateRawSync(compressed);
    } else {
      content = Buffer.alloc(0);
    }

    entries[name] = content.toString('utf8');

    centralOffset += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
}

function parseSharedStrings(xml = '') {
  const result = [];
  const siRegex = /<si[\s\S]*?<\/si>/g;
  const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;

  const items = xml.match(siRegex) || [];

  for (const si of items) {
    let text = '';
    let match;

    while ((match = tRegex.exec(si))) {
      text += decodeXmlEntities(match[1]);
    }

    result.push(text);
  }

  return result;
}

function parseXlsxBuffer(buffer) {
  const entries = readZipEntries(buffer);
  const sharedStrings = parseSharedStrings(entries['xl/sharedStrings.xml'] || '');
  const sheetXml =
    entries['xl/worksheets/sheet1.xml'] ||
    Object.entries(entries).find(([name]) => name.startsWith('xl/worksheets/sheet'))?.[1];

  if (!sheetXml) {
    throw new Error('No worksheet found in XLSX file');
  }

  const rows = [];
  const rowRegex = /<row[^>]*>([\s\S]*?)<\/row>/g;
  const cellRegex = /<c([^>]*)>([\s\S]*?)<\/c>/g;
  let rowMatch;

  while ((rowMatch = rowRegex.exec(sheetXml))) {
    const cells = [];
    let cellMatch;

    while ((cellMatch = cellRegex.exec(rowMatch[1]))) {
      const attrs = cellMatch[1] || '';
      const body = cellMatch[2] || '';
      const ref = attrs.match(/r="([A-Z]+)\d+"/)?.[1] || '';
      const type = attrs.match(/t="([^"]+)"/)?.[1] || '';
      const columnIndex = ref ? columnLettersToIndex(ref) : cells.length;

      let value = '';

      if (type === 'inlineStr') {
        value = body.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] || '';
      } else {
        value = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1] || '';
      }

      if (type === 's') {
        value = sharedStrings[parseInt(value, 10)] || '';
      }

      cells[columnIndex] = decodeXmlEntities(value);
    }

    if (cells.some((item) => String(item || '').trim() !== '')) {
      rows.push(cells.map((item) => String(item || '').trim()));
    }
  }

  return rows;
}

function normalizeHeader(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

function mapRouterColumn(header) {
  const key = normalizeHeader(header);

  const aliases = {
    name: ['name', 'router_name', 'router'],
    ip_address: ['ip_address', 'ip', 'ipaddress', 'address', 'host'],
    api_port: ['api_port', 'port', 'apiport'],
    api_username: ['api_username', 'username', 'user', 'api_user'],
    api_password: ['api_password', 'password', 'pass', 'api_pass'],
    group_tag: ['group_tag', 'group', 'tag'],
    description: ['description', 'comment', 'note'],
  };

  for (const [field, names] of Object.entries(aliases)) {
    if (names.includes(key)) return field;
  }

  return null;
}

function rowsToObjects(rows = []) {
  if (!rows.length) return [];

  const headers = rows[0].map((header) => mapRouterColumn(header));

  return rows.slice(1).map((row, index) => {
    const item = {
      rowNumber: index + 2,
      data: {},
    };

    row.forEach((value, colIndex) => {
      const field = headers[colIndex];
      if (!field) return;

      item.data[field] = String(value || '').trim();
    });

    return item;
  });
}

function parseBulkRouterFile(fileName, fileBase64) {
  if (!fileName || !fileBase64) {
    throw new Error('File is required');
  }

  const buffer = Buffer.from(fileBase64, 'base64');
  const lower = String(fileName).toLowerCase();

  if (lower.endsWith('.csv')) {
    return rowsToObjects(parseCSVText(buffer.toString('utf8')));
  }

  if (lower.endsWith('.xlsx')) {
    return rowsToObjects(parseXlsxBuffer(buffer));
  }

  throw new Error('Only CSV or XLSX file allowed');
}

function validateBulkRouterRows(rawRows, db) {
  const existingNames = new Set(
    db.routers.map((router) => String(router.name || '').toLowerCase())
  );
  const existingIps = new Set(
    db.routers.map((router) => String(router.ip_address || '').toLowerCase())
  );

  const seenNames = new Set();
  const seenIps = new Set();

  return rawRows
    .filter((row) => Object.values(row.data || {}).some((value) => String(value || '').trim() !== ''))
    .map((row) => {
      const data = {
        name: String(row.data.name || '').trim(),
        ip_address: String(row.data.ip_address || '').trim(),
        api_port: parseInt(row.data.api_port, 10) || 8728,
        api_username: String(row.data.api_username || '').trim(),
        api_password: String(row.data.api_password || '').trim(),
        group_tag: String(row.data.group_tag || '').trim(),
        description: String(row.data.description || '').trim(),
      };

      const errors = [];
      const nameKey = data.name.toLowerCase();
      const ipKey = data.ip_address.toLowerCase();

      if (!data.name) errors.push('Missing name');
      if (!data.ip_address) errors.push('Missing IP address');
      if (!data.api_username) errors.push('Missing API username');
      if (!data.api_password) errors.push('Missing API password');
      if (data.api_port < 1 || data.api_port > 65535) errors.push('Invalid API port');

      if (data.name && existingNames.has(nameKey)) errors.push('Router name already exists');
      if (data.ip_address && existingIps.has(ipKey)) errors.push('Router IP already exists');
      if (data.name && seenNames.has(nameKey)) errors.push('Duplicate name in file');
      if (data.ip_address && seenIps.has(ipKey)) errors.push('Duplicate IP in file');

      if (data.name) seenNames.add(nameKey);
      if (data.ip_address) seenIps.add(ipKey);

      return {
        rowNumber: row.rowNumber,
        data,
        valid: errors.length === 0,
        errors,
      };
    });
}

/**
 * POST /api/routers/bulk-preview
 */
const bulkPreviewRouters = async (req, res) => {
  try {
    ensureDB();

    const rows = parseBulkRouterFile(req.body.fileName, req.body.fileBase64);
    const db = readDB();
    const previewRows = validateBulkRouterRows(rows, db);

    res.json({
      total: previewRows.length,
      valid: previewRows.filter((row) => row.valid).length,
      invalid: previewRows.filter((row) => !row.valid).length,
      rows: previewRows,
    });
  } catch (err) {
    logger.error('Bulk router preview error:', err);
    res.status(400).json({ error: err.message || 'Failed to preview file' });
  }
};

/**
 * POST /api/routers/bulk-import
 */
const bulkImportRouters = async (req, res) => {
  try {
    ensureDB();

    const rows = parseBulkRouterFile(req.body.fileName, req.body.fileBase64);
    const db = readDB();
    const previewRows = validateBulkRouterRows(rows, db);
    const validRows = previewRows.filter((row) => row.valid);

    const importedRouters = validRows.map((row) => {
      const router = {
        id: uuidv4(),
        name: row.data.name,
        ip_address: row.data.ip_address,
        api_port: parseInt(row.data.api_port, 10) || 8728,
        api_username: row.data.api_username,
        api_password: row.data.api_password,
        description: row.data.description || '',
        group_tag: row.data.group_tag || '',
        identity: null,
        model: null,
        ros_version: null,
        board_name: null,
        is_active: true,
        last_seen: null,
        last_connected: null,
        status: 'offline',
        created_at: now(),
        updated_at: now(),
      };

      db.routers.push(router);
      return router;
    });

    writeDB(db);

    addAuditLog({
      user_id: req.user?.id || null,
      action: 'bulk_import_routers',
      module: 'routers',
      details: {
        imported: importedRouters.length,
        invalid: previewRows.filter((row) => !row.valid).length,
        fileName: req.body.fileName,
      },
    });

    res.status(201).json({
      success: true,
      imported: importedRouters.length,
      invalid: previewRows.filter((row) => !row.valid).length,
      routers: importedRouters.map((router) => safeRouter(router, true)),
      rows: previewRows,
    });
  } catch (err) {
    logger.error('Bulk router import error:', err);
    res.status(400).json({ error: err.message || 'Failed to import routers' });
  }
};


module.exports = {
  getRouters,
  getRouter,
  createRouter,
  updateRouter,
  deleteRouter,
  connectRouter,
  disconnectRouter,
  rebootRouter,
  rawTerminal,
  bulkPreviewRouters,
  bulkImportRouters,
  getDashboard,
  getMetricsHistory,
};