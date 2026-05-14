/**
 * Local JSON Seed
 * Creates default users and sample routers
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const {
  ensureDB,
  readDB,
  writeDB,
  now,
} = require('./localStore');
const logger = require('../utils/logger');

async function seed() {
  try {
    ensureDB();

    const db = readDB();

    async function createUserIfMissing(user) {
      const exists = db.users.some(
        (item) => item.username === user.username || item.email === user.email
      );

      if (exists) return;

      const passwordHash = await bcrypt.hash(user.password, 12);

      db.users.push({
        id: user.id,
        username: user.username,
        email: user.email,
        password_hash: passwordHash,
        full_name: user.full_name,
        role: user.role,
        is_active: true,
        last_login: null,
        created_at: now(),
        updated_at: now(),
      });
    }

    await createUserIfMissing({
      id: '00000000-0000-4000-8000-000000000001',
      username: 'superadmin',
      email: 'admin@mikrotik-panel.local',
      password: 'Admin@123',
      full_name: 'Super Administrator',
      role: 'superadmin',
    });

    await createUserIfMissing({
      id: '00000000-0000-4000-8000-000000000002',
      username: 'admin',
      email: 'operator@mikrotik-panel.local',
      password: 'Admin@456',
      full_name: 'Network Administrator',
      role: 'admin',
    });

    await createUserIfMissing({
      id: '00000000-0000-4000-8000-000000000003',
      username: 'viewer',
      email: 'viewer@mikrotik-panel.local',
      password: 'Read@789',
      full_name: 'Read Only User',
      role: 'readonly',
    });

    const sampleRouters = [
      {
        id: '00000000-0000-4000-8000-000000000101',
        name: 'Core Router 01',
        ip_address: '192.168.1.1',
        api_port: 8728,
        api_username: 'admin',
        api_password: 'password',
        description: 'Main core router',
        group_tag: 'core',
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
      },
      {
        id: '00000000-0000-4000-8000-000000000102',
        name: 'Edge Router 02',
        ip_address: '192.168.2.1',
        api_port: 8728,
        api_username: 'admin',
        api_password: 'password',
        description: 'Edge/ISP router',
        group_tag: 'edge',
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
      },
      {
        id: '00000000-0000-4000-8000-000000000103',
        name: 'Branch Router 03',
        ip_address: '10.10.1.1',
        api_port: 8728,
        api_username: 'admin',
        api_password: 'password',
        description: 'Branch office router',
        group_tag: 'branch',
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
      },
    ];

    for (const router of sampleRouters) {
      const exists = db.routers.some((item) => item.id === router.id);
      if (!exists) {
        db.routers.push(router);
      }
    }

    writeDB(db);

    logger.info('Local JSON seed completed!');
    logger.info('Default credentials:');
    logger.info('  superadmin / Admin@123');
    logger.info('  admin / Admin@456');
    logger.info('  viewer / Read@789');

    process.exit(0);
  } catch (err) {
    logger.error('Local JSON seed failed:', err);
    process.exit(1);
  }
}

seed();