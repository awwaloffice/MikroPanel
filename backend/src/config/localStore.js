const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const AUDIT_LOGS_FILE = path.join(DATA_DIR, 'auditLogs.json');
const SYSTEM_LOGS_FILE = path.join(DATA_DIR, 'systemLogs.json');
const ROUTER_METRICS_FILE = path.join(DATA_DIR, 'routerMetrics.json');
const MAX_ROUTER_METRICS = Number(process.env.MAX_ROUTER_METRICS || 5000);
const defaultDB = {
  users: [],
  refresh_tokens: [],
  routers: [],
  user_router_permissions: [],
  user_module_permissions: [],
  scheduled_backups: [],
  backup_files: [],
  notifications: [],
};

function now() {
  return new Date().toISOString();
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile(filePath, fallback) {
  try {
    ensureDataDir();

    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2));
      return fallback;
    }

    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw || JSON.stringify(fallback));

    return parsed;
  } catch (err) {
    throw new Error(`Failed to read JSON file ${path.basename(filePath)}: ${err.message}`);
  }
}

function writeJsonFile(filePath, data) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  } catch (err) {
    throw new Error(`Failed to write JSON file ${path.basename(filePath)}: ${err.message}`);
  }
}

function ensureArrayJsonFile(filePath) {
  const data = readJsonFile(filePath, []);

  if (!Array.isArray(data)) {
    writeJsonFile(filePath, []);
    return [];
  }

  return data;
}

function readDB() {
  try {
    ensureDataDir();

    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(defaultDB, null, 2));
    }

    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(raw || '{}');
  } catch (err) {
    throw new Error(`Failed to read local database: ${err.message}`);
  }
}

function writeDB(db) {
  try {
    ensureDataDir();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch (err) {
    throw new Error(`Failed to write local database: ${err.message}`);
  }
}

function getAuditLogsData() {
  return ensureArrayJsonFile(AUDIT_LOGS_FILE);
}

function saveAuditLogsData(logs) {
  writeJsonFile(AUDIT_LOGS_FILE, Array.isArray(logs) ? logs : []);
}

function getSystemLogsData() {
  return ensureArrayJsonFile(SYSTEM_LOGS_FILE);
}

function saveSystemLogsData(logs) {
  writeJsonFile(SYSTEM_LOGS_FILE, Array.isArray(logs) ? logs : []);
}
function getRouterMetricsData() {
  return ensureArrayJsonFile(ROUTER_METRICS_FILE);
}

function saveRouterMetricsData(metrics) {
  const safeMetrics = Array.isArray(metrics) ? metrics : [];
  const limitedMetrics = safeMetrics.slice(-MAX_ROUTER_METRICS);

  writeJsonFile(ROUTER_METRICS_FILE, limitedMetrics);
}

function migrateOldRouterMetrics(db) {
  if (!Array.isArray(db.router_metrics)) {
    return false;
  }

  const oldMetrics = db.router_metrics;
  const currentMetrics = getRouterMetricsData();

  if (oldMetrics.length > 0 && currentMetrics.length === 0) {
    saveRouterMetricsData(oldMetrics);
  }

  delete db.router_metrics;
  return true;
}
function migrateOldAuditLogs(db) {
  if (!Array.isArray(db.audit_logs)) {
    return false;
  }

  const oldLogs = db.audit_logs;
  const currentAuditLogs = getAuditLogsData();

  if (oldLogs.length > 0 && currentAuditLogs.length === 0) {
    saveAuditLogsData(oldLogs);
  }

  delete db.audit_logs;
  return true;
}

function ensureDB() {
  ensureDataDir();

  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultDB, null, 2));
  }

  ensureArrayJsonFile(AUDIT_LOGS_FILE);
  ensureArrayJsonFile(SYSTEM_LOGS_FILE);
  ensureArrayJsonFile(ROUTER_METRICS_FILE);

  const db = readDB();
  let changed = false;

  for (const key of Object.keys(defaultDB)) {
    if (!Array.isArray(db[key])) {
      db[key] = [];
      changed = true;
    }
  }

  if (migrateOldAuditLogs(db)) {
    changed = true;
  }
    if (migrateOldRouterMetrics(db)) {
    changed = true;
  }

  if (changed) {
    writeDB(db);
  }

  return db;
}

function getTable(tableName) {
  if (tableName === 'audit_logs') {
    return getAuditLogsData();
  }

  if (tableName === 'system_logs') {
    return getSystemLogsData();
  }
    if (tableName === 'router_metrics') {
    return getRouterMetricsData();
  }

  const db = ensureDB();

  if (!Array.isArray(db[tableName])) {
    db[tableName] = [];
    writeDB(db);
  }

  return db[tableName];
}

function insert(tableName, data) {
  if (tableName === 'audit_logs') {
    return addAuditLog(data);
  }

  if (tableName === 'system_logs') {
    return addSystemLog(data);
  }
    if (tableName === 'router_metrics') {
    const metrics = getRouterMetricsData();

    const row = {
      id: data.id || uuidv4(),
      ...data,
    };

    metrics.push(row);
    saveRouterMetricsData(metrics);

    return row;
  }

  const db = ensureDB();

  const row = {
    id: data.id || uuidv4(),
    ...data,
  };

  if (!Array.isArray(db[tableName])) {
    db[tableName] = [];
  }

  db[tableName].push(row);
  writeDB(db);

  return row;
}

function update(tableName, id, changes) {
  if (tableName === 'audit_logs') {
    const logs = getAuditLogsData();
    const index = logs.findIndex((item) => String(item.id) === String(id));

    if (index === -1) {
      return null;
    }

    logs[index] = {
      ...logs[index],
      ...changes,
      updated_at: changes.updated_at || now(),
    };

    saveAuditLogsData(logs);
    return logs[index];
  }

  if (tableName === 'system_logs') {
    const logs = getSystemLogsData();
    const index = logs.findIndex((item) => String(item.id) === String(id));

    if (index === -1) {
      return null;
    }

    logs[index] = {
      ...logs[index],
      ...changes,
      updated_at: changes.updated_at || now(),
    };

    saveSystemLogsData(logs);
    return logs[index];
  }

  const db = ensureDB();

  if (!Array.isArray(db[tableName])) {
    db[tableName] = [];
  }

  const index = db[tableName].findIndex((item) => item.id === id);

  if (index === -1) {
    return null;
  }

  db[tableName][index] = {
    ...db[tableName][index],
    ...changes,
    updated_at: changes.updated_at || now(),
  };

  writeDB(db);
  return db[tableName][index];
}

function remove(tableName, id) {
  if (tableName === 'audit_logs') {
    const logs = getAuditLogsData();
    const index = logs.findIndex((item) => String(item.id) === String(id));

    if (index === -1) {
      return null;
    }

    const deleted = logs[index];
    logs.splice(index, 1);
    saveAuditLogsData(logs);

    return deleted;
  }
    if (tableName === 'router_metrics') {
    const metrics = getRouterMetricsData();
    const index = metrics.findIndex((item) => String(item.id) === String(id));

    if (index === -1) {
      return null;
    }

    const deleted = metrics[index];
    metrics.splice(index, 1);
    saveRouterMetricsData(metrics);

    return deleted;
  }

  if (tableName === 'system_logs') {
    const logs = getSystemLogsData();
    const index = logs.findIndex((item) => String(item.id) === String(id));

    if (index === -1) {
      return null;
    }

    const deleted = logs[index];
    logs.splice(index, 1);
    saveSystemLogsData(logs);

    return deleted;
  }

  const db = ensureDB();

  if (!Array.isArray(db[tableName])) {
    db[tableName] = [];
  }

  const index = db[tableName].findIndex((item) => item.id === id);

  if (index === -1) {
    return null;
  }

  const deleted = db[tableName][index];
  db[tableName].splice(index, 1);
  writeDB(db);

  return deleted;
}

function findById(tableName, id) {
  if (tableName === 'audit_logs') {
    return getAuditLogsData().find((item) => String(item.id) === String(id)) || null;
  }

  if (tableName === 'system_logs') {
    return getSystemLogsData().find((item) => String(item.id) === String(id)) || null;
  }
    if (tableName === 'router_metrics') {
    return getRouterMetricsData().find((item) => String(item.id) === String(id)) || null;
  }

  const db = ensureDB();

  if (!Array.isArray(db[tableName])) {
    return null;
  }

  return db[tableName].find((item) => item.id === id) || null;
}

function getNextNumericId(items) {
  const maxId = items.reduce((max, item) => {
    const n = parseInt(item.id, 10);
    return Number.isNaN(n) ? max : Math.max(max, n);
  }, 0);

  return maxId + 1;
}

function addAuditLog(data) {
  ensureDB();

  const logs = getAuditLogsData();

  const row = {
    id: getNextNumericId(logs),
    user_id: data.user_id || null,
    router_id: data.router_id || null,
    action: data.action,
    module: data.module || null,
    details: data.details || null,
    ip_address: data.ip_address || null,
    user_agent: data.user_agent || null,
    created_at: now(),
  };

  logs.push(row);
  saveAuditLogsData(logs);

  return row;
}

function addSystemLog(data) {
  ensureDB();

  const logs = getSystemLogsData();

  const row = {
    id: getNextNumericId(logs),
    level: data.level || 'info',
    message: data.message || '',
    module: data.module || null,
    details: data.details || null,
    created_at: now(),
  };

  logs.push(row);
  saveSystemLogsData(logs);

  return row;
}

module.exports = {
  DATA_DIR,
  DB_FILE,
  AUDIT_LOGS_FILE,
  SYSTEM_LOGS_FILE,
  ROUTER_METRICS_FILE,
  ensureDB,
  readDB,
  writeDB,
  getAuditLogsData,
  saveAuditLogsData,
  getSystemLogsData,
  saveSystemLogsData,
  getRouterMetricsData,
  saveRouterMetricsData,
  getTable,
  insert,
  update,
  remove,
  findById,
  addAuditLog,
  addSystemLog,
  now,
};