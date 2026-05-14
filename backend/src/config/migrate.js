/**
 * Local JSON Migration
 * Creates backend/data/db.json
 */

require('dotenv').config();
const { ensureDB, DB_FILE } = require('./localStore');
const logger = require('../utils/logger');

try {
  ensureDB();
  logger.info(`Local JSON database ready: ${DB_FILE}`);
  process.exit(0);
} catch (err) {
  logger.error('Local JSON migration failed:', err);
  process.exit(1);
}