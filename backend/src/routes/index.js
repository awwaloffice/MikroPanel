/**
 * API Routes - Complete route definitions
 */

const express = require('express');
const router = express.Router();
const { authenticate, requireRole, checkRouterAccess } = require('../middleware/auth');

const authCtrl = require('../controllers/authController');
const routerCtrl = require('../controllers/routerController');
const userCtrl = require('../controllers/userController');
const {
  interfacesController: ifaceCtrl,
  pppController: pppCtrl,
  firewallController: fwCtrl,
  extraController,
  dhcpController: dhcpCtrl,
  poolController,
  logsController,
  toolsController,
  systemUsersController,
  notificationsController,
} = require('../controllers/moduleControllers');

// ── Auth ──────────────────────────────────────────────
router.post('/auth/login', authCtrl.login);
router.post('/auth/refresh', authCtrl.refreshToken);
router.post('/auth/logout', authenticate, authCtrl.logout);
router.get('/auth/me', authenticate, authCtrl.getMe);
router.put('/auth/change-password', authenticate, authCtrl.changePassword);

// ── Notifications ──────────────────────────────────────
router.get('/notifications', authenticate, notificationsController.list);
router.put('/notifications/read', authenticate, notificationsController.markRead);

// ── Users (admin+) ────────────────────────────────────
router.get('/users', authenticate, requireRole('superadmin', 'admin'), userCtrl.getUsers);
router.get('/users/:id', authenticate, requireRole('superadmin', 'admin'), userCtrl.getUser);
router.post('/users', authenticate, requireRole('superadmin', 'admin'), userCtrl.createUser);
router.put('/users/:id', authenticate, requireRole('superadmin', 'admin'), userCtrl.updateUser);
router.delete('/users/:id', authenticate, requireRole('superadmin'), userCtrl.deleteUser);
router.put('/users/:id/reset-password', authenticate, requireRole('superadmin', 'admin'), userCtrl.resetPassword);
router.post('/users/:id/router-permissions', authenticate, requireRole('superadmin', 'admin'), userCtrl.setRouterPermissions);
router.post('/users/:id/module-permissions', authenticate, requireRole('superadmin', 'admin'), userCtrl.setModulePermissions);
router.get('/audit-logs', authenticate, requireRole('superadmin', 'admin'), userCtrl.getAuditLogs);
router.post('/audit-logs/cleanup', authenticate, requireRole('superadmin', 'admin'), userCtrl.cleanupAuditLogs);
router.delete('/audit-logs', authenticate, requireRole('superadmin', 'admin'), userCtrl.clearAllAuditLogs);
router.get('/audit-settings', authenticate, requireRole('superadmin', 'admin'), userCtrl.getAuditSettings);
router.put('/audit-settings', authenticate, requireRole('superadmin', 'admin'), userCtrl.updateAuditSettings);

// ── Routers ───────────────────────────────────────────
router.get('/routers', authenticate, routerCtrl.getRouters);
router.post('/routers/bulk-preview', authenticate, requireRole('superadmin', 'admin'), routerCtrl.bulkPreviewRouters);
router.post('/routers/bulk-import', authenticate, requireRole('superadmin', 'admin'), routerCtrl.bulkImportRouters);
router.get('/routers/:id', authenticate, routerCtrl.getRouter);
router.post('/routers', authenticate, requireRole('superadmin', 'admin'), routerCtrl.createRouter);
router.put('/routers/:id', authenticate, requireRole('superadmin', 'admin'), routerCtrl.updateRouter);
router.delete('/routers/:id', authenticate, requireRole('superadmin', 'admin'), routerCtrl.deleteRouter);
router.post('/routers/:id/connect', authenticate, routerCtrl.connectRouter);
router.post('/routers/:id/disconnect', authenticate, routerCtrl.disconnectRouter);
router.post('/routers/:id/reboot', authenticate, requireRole('superadmin', 'admin'), routerCtrl.rebootRouter);

// ── Per-Router modules ────────────────────────────────
const R = '/routers/:routerId';

// Dashboard
router.get(`${R}/dashboard`, authenticate, routerCtrl.getDashboard);
router.get(`${R}/metrics/history`, authenticate, routerCtrl.getMetricsHistory);
router.get(`${R}/dashboard-extra`, authenticate, toolsController.dashboardExtra);

// Interfaces
// Interfaces
router.get(`${R}/interfaces`, authenticate, ifaceCtrl.list);
router.post(`${R}/interfaces`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.create);
router.put(`${R}/interfaces/toggle`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.toggle);
router.put(`${R}/interfaces`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.update);
router.post(`${R}/interfaces/ppp-disconnect`, authenticate, requireRole('superadmin', 'admin', 'write', 'readonly'), ifaceCtrl.disconnectPPP);

// VXLAN VTEP routes
router.get(`${R}/interfaces/vxlan/vteps`, authenticate, ifaceCtrl.vxlanVtepList);
router.post(`${R}/interfaces/vxlan/vteps`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.vxlanVtepCreate);
router.put(`${R}/interfaces/vxlan/vteps/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.vxlanVtepUpdate);
router.delete(`${R}/interfaces/vxlan/vteps/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.vxlanVtepRemove);

router.delete(`${R}/interfaces/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), ifaceCtrl.remove);
router.get(`${R}/interfaces/:name/traffic`, authenticate, ifaceCtrl.traffic);


// PPP
router.get(`${R}/ppp/active`, authenticate, pppCtrl.activeList);
router.post(`${R}/ppp/active/traffic`, authenticate, pppCtrl.traffic);
router.delete(`${R}/ppp/active/:id`, authenticate, requireRole('superadmin', 'admin', 'write', 'readonly'), pppCtrl.disconnect);
router.get(`${R}/ppp/secrets`, authenticate, pppCtrl.secretList);
router.post(`${R}/ppp/secrets`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.secretCreate);
router.put(`${R}/ppp/secrets/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.secretUpdate);
router.delete(`${R}/ppp/secrets/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.secretDelete);

router.get(`${R}/ppp/profiles`, authenticate, pppCtrl.profileList);
router.post(`${R}/ppp/profiles`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.profileCreate);
router.put(`${R}/ppp/profiles/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.profileUpdate);
router.delete(`${R}/ppp/profiles/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.profileDelete);
router.get(`${R}/ppp/servers`, authenticate, pppCtrl.serverList);
router.put(`${R}/ppp/servers/:type`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.serverUpdate);
router.post(`${R}/ppp/servers/pppoe`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.pppoeServerCreate);
router.put(`${R}/ppp/servers/pppoe/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.pppoeServerUpdate);
router.delete(`${R}/ppp/servers/pppoe/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), pppCtrl.pppoeServerDelete);

// Firewall
router.get(`${R}/firewall/filter`, authenticate, fwCtrl.filterList);
router.post(`${R}/firewall/filter`, authenticate, requireRole('superadmin', 'admin', 'write'), fwCtrl.filterCreate);
router.put(`${R}/firewall/filter/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), fwCtrl.filterUpdate);
router.delete(`${R}/firewall/filter/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), fwCtrl.filterDelete);

router.get(`${R}/firewall/nat`, authenticate, fwCtrl.natList);
router.post(`${R}/firewall/nat`, authenticate, requireRole('superadmin', 'admin', 'write'), fwCtrl.natCreate);
router.put(`${R}/firewall/nat/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), fwCtrl.natUpdate);
router.delete(`${R}/firewall/nat/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), fwCtrl.natDelete);

// Firewall - Queues
router.get(`${R}/extra/queues`, authenticate, extraController.queueList);
router.post(`${R}/extra/queues`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueCreate);
router.put(`${R}/extra/queues/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueUpdate);
router.put(`${R}/extra/queues/:id/toggle`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueToggle);
router.delete(`${R}/extra/queues/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueDelete);
router.get(`${R}/extra/queues/:id/traffic`, authenticate, extraController.queueTraffic);
router.get(`${R}/extra/queues-traffic`, authenticate, extraController.queuesTraffic);

// Firewall - Queue Types
router.get(`${R}/extra/queue-types`, authenticate, extraController.queueTypeList);
router.post(`${R}/extra/queue-types`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueTypeCreate);
router.put(`${R}/extra/queue-types/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueTypeUpdate);
router.delete(`${R}/extra/queue-types/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.queueTypeDelete);

// Firewall - Router Ports
router.get(`${R}/extra/router-ports`, authenticate, extraController.routerPortList);
router.put(`${R}/extra/router-ports/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.routerPortUpdate);
router.put(`${R}/extra/router-ports/:id/toggle`, authenticate, requireRole('superadmin', 'admin', 'write'), extraController.routerPortToggle);

router.get(`${R}/firewall/mangle`, authenticate, fwCtrl.mangleList);

// DHCP
router.get(`${R}/dhcp/servers`, authenticate, dhcpCtrl.serverList);
router.get(`${R}/dhcp/leases`, authenticate, dhcpCtrl.leaseList);
router.post(`${R}/dhcp/leases`, authenticate, requireRole('superadmin', 'admin', 'write'), dhcpCtrl.leaseCreate);
router.delete(`${R}/dhcp/leases/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), dhcpCtrl.leaseDelete);

// Pools
router.get(`${R}/pools`, authenticate, poolController.list);
router.post(`${R}/pools`, authenticate, requireRole('superadmin', 'admin', 'write'), poolController.create);
router.put(`${R}/pools/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), poolController.update);
router.delete(`${R}/pools/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), poolController.remove);

// Logs
router.get(`${R}/logs`, authenticate, logsController.list);

// Tools
router.post(`${R}/tools/ping`, authenticate, toolsController.ping);
router.post(`${R}/tools/traceroute`, authenticate, toolsController.traceroute);
router.get(`${R}/tools/dns`, authenticate, toolsController.dns);
router.post(`${R}/tools/terminal`, authenticate, toolsController.terminal);
router.post(`${R}/tools/raw-terminal`, authenticate, requireRole('superadmin'), routerCtrl.rawTerminal);

// System Users
router.get(`${R}/system/users`, authenticate, systemUsersController.list);
router.post(`${R}/system/users`, authenticate, requireRole('superadmin', 'admin', 'write'), systemUsersController.create);
router.delete(`${R}/system/users/:id`, authenticate, requireRole('superadmin', 'admin', 'write'), systemUsersController.remove);

module.exports = router;