/**
 * MikroTik Module Controllers
 * Interfaces, PPP, Firewall, DHCP, Pools, Logs, Tools
 */

const mikrotik = require('../services/mikrotik');
const { ensureDB, readDB, writeDB, now } = require('../config/localStore');

// Helper to get router record from DB
// Helper to get router record from local JSON DB
const getRouterRecord = async (routerId) => {
  ensureDB();

  const db = readDB();
  const router = db.routers.find((item) => item.id === routerId);

  if (!router) {
    throw Object.assign(new Error('Router not found'), { statusCode: 404 });
  }

  return router;
};

// ================================
// INTERFACES
// ================================
const interfacesController = {
  list: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getInterfaces(router);
      res.json(data);
    } catch (err) {
      res.status(err.statusCode || 503).json({ error: err.message });
    }
  },

  create: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addInterface(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  toggle: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const { id, enabled } = req.body;

      if (!id) {
        return res.status(400).json({ error: 'Interface id required' });
      }

      await mikrotik.setInterfaceEnabled(router, id, enabled);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  update: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const { id, ...data } = req.body;

      if (!id) {
        return res.status(400).json({ error: 'Interface id required' });
      }

      await mikrotik.editInterface(router, id, data);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  remove: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteInterface(router, req.params.id, req.query.type);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  traffic: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getInterfaceTraffic(router, req.params.name);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
    disconnectPPP: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const { interfaceName } = req.body;

      if (!interfaceName) {
        return res.status(400).json({ error: 'Interface name required' });
      }

      const user = await mikrotik.disconnectPPPByInterface(router, interfaceName);

      res.json({
        success: true,
        user,
      });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  vxlanVtepList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getVxlanVteps(router);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  vxlanVtepCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addVxlanVtep(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  vxlanVtepUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);

      if (!req.params.id) {
        return res.status(400).json({ error: 'VTEP id required' });
      }

      await mikrotik.editVxlanVtep(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  vxlanVtepRemove: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);

      if (!req.params.id) {
        return res.status(400).json({ error: 'VTEP id required' });
      }

      await mikrotik.deleteVxlanVtep(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// PPP
// ================================
const pppController = {
  activeList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getPPPActive(router);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  traffic: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getPPPActiveTraffic(router, req.body);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  disconnect: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.disconnectPPPUser(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  secretList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getPPPSecrets(router);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  secretCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addPPPSecret(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  secretUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editPPPSecret(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  secretDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deletePPPSecret(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  profileList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getPPPProfiles(router);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  profileCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addPPPProfile(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  profileUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editPPPProfile(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  profileDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deletePPPProfile(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  serverList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getPPPServers(router);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  serverUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.setPPPServer(router, req.params.type, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  pppoeServerCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addPPPoEServer(router, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  pppoeServerUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editPPPoEServer(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  pppoeServerDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deletePPPoEServer(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// FIREWALL
// ================================
const firewallController = {
  filterList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getFirewallFilter(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  filterCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addFirewallFilter(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  filterUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editFirewallFilter(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  filterDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteFirewallFilter(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  natList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getFirewallNAT(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  natCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addFirewallNAT(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
  natUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editFirewallNAT(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  natDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteFirewallNAT(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  mangleList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getFirewallMangle(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// DHCP
// ================================
const dhcpController = {
  serverList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getDHCPServers(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  leaseList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getDHCPLeases(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  leaseCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addDHCPLease(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  leaseDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteDHCPLease(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// IP POOLS
// ================================
const poolController = {
  list: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getIPPools(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  create: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addIPPool(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  update: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editIPPool(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  remove: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteIPPool(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// EXTRA - QUEUES / QUEUE TYPES / ROUTER PORTS
// ================================
const extraController = {
  routerPortList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getRouterServices(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  routerPortUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editRouterService(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  routerPortToggle: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.setRouterServiceEnabled(router, req.params.id, req.body.enabled);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getSimpleQueues(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addSimpleQueue(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editSimpleQueue(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueToggle: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.setSimpleQueueEnabled(router, req.params.id, req.body.enabled);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteSimpleQueue(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueTraffic: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getSimpleQueueTraffic(router, req.params.id));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
  queuesTraffic: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getAllSimpleQueueTraffic(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
  queueTypeList: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getQueueTypes(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueTypeCreate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addQueueType(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueTypeUpdate: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.editQueueType(router, req.params.id, req.body);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  queueTypeDelete: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteQueueType(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// LOGS
// ================================
const logsController = {
  list: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const data = await mikrotik.getSystemLogs(router, req.query);
      const { topics, search } = req.query;

      let filtered = data;

      if (topics) {
        filtered = filtered.filter(l => l.topics && l.topics.includes(topics));
      }

      if (search) {
        filtered = filtered.filter(
          l => l.message && l.message.toLowerCase().includes(search.toLowerCase())
        );
      }

      res.json(filtered.slice(0, 500));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// TOOLS
// ================================
const toolsController = {
  ping: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const { address, count = 4 } = req.body;

      if (!address) {
        return res.status(400).json({ error: 'Address required' });
      }

      const data = await mikrotik.pingTool(router, address, count);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  traceroute: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const { address } = req.body;

      if (!address) {
        return res.status(400).json({ error: 'Address required' });
      }

      const data = await mikrotik.tracerouteTool(router, address);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  dns: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      const { name } = req.query;

      if (!name) {
        return res.status(400).json({ error: 'Name required' });
      }

      const data = await mikrotik.dnsLookup(router, name);
      res.json(data);
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  dashboardExtra: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);

      const [routes, clock, ntp, ping] = await Promise.allSettled([
        mikrotik.getActiveRoutes(router),
        mikrotik.getSystemClock(router),
        mikrotik.getNtpServers(router),
        mikrotik.pingTool(router, '8.8.8.8', 4),
      ]);

      let pingValue = [];

      if (ping.status === 'fulfilled') {
        pingValue = Array.isArray(ping.value) ? ping.value : [];

        if (pingValue.length === 0) {
          pingValue = [
            {
              sent: 4,
              received: 0,
              lost: 4,
              'packet-loss': '100%',
              status: 'timeout',
              address: '8.8.8.8',
              summary: true,
            },
          ];
        }
      } else {
        pingValue = [
          {
            sent: 4,
            received: 0,
            lost: 4,
            'packet-loss': '100%',
            status: 'timeout',
            error: ping.reason?.message || 'Ping timeout',
            address: '8.8.8.8',
            summary: true,
          },
        ];
      }

      res.json({
        activeRoutes:
          routes.status === 'fulfilled'
            ? routes.value
            : { total: 0, static: 0, bgp: 0, ospf: 0, dac: 0 },

        systemClock: clock.status === 'fulfilled' ? clock.value : {},

        ntpServers: ntp.status === 'fulfilled' ? ntp.value : [],

        ping: pingValue,
      });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  terminal: async (req, res) => {
    const ALLOWED_COMMANDS = [
      '/system/resource/print',
      '/interface/print',
      '/ppp/active/print',
      '/ip/address/print',
      '/ip/route/print',
      '/system/identity/print',
      '/log/print',
      '/ip/dns/print',
    ];

    try {
      const router = await getRouterRecord(req.params.routerId);
      const { command } = req.body;

      if (!command) {
        return res.status(400).json({ error: 'Command required' });
      }

      const normalizedCmd = command.trim().toLowerCase();

      const allowed = ALLOWED_COMMANDS.some(
        c => normalizedCmd === c.toLowerCase()
      );

      if (!allowed) {
        return res.status(403).json({
          error: 'Command not allowed. Only read-only commands are permitted.',
        });
      }

      const data = await mikrotik.executeCommand(router, command);
      res.json({ output: data });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// SYSTEM USERS
// ================================
const systemUsersController = {
  list: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      res.json(await mikrotik.getSystemUsers(router));
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  create: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.addSystemUser(router, req.body);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },

  remove: async (req, res) => {
    try {
      const router = await getRouterRecord(req.params.routerId);
      await mikrotik.deleteSystemUser(router, req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(503).json({ error: err.message });
    }
  },
};

// ================================
// NOTIFICATIONS
// ================================
// ================================
// NOTIFICATIONS
// ================================
const notificationsController = {
  list: async (req, res) => {
    try {
      ensureDB();

      const db = readDB();

      const notifications = db.notifications
        .filter((item) => item.user_id === req.user.id)
        .sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() -
            new Date(a.created_at || 0).getTime()
        )
        .slice(0, 50);

      res.json(notifications);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },

  markRead: async (req, res) => {
    try {
      ensureDB();

      const db = readDB();

      db.notifications = db.notifications.map((item) => {
        if (item.user_id === req.user.id) {
          return {
            ...item,
            is_read: true,
            updated_at: now(),
          };
        }

        return item;
      });

      writeDB(db);

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
};

module.exports = {
  interfacesController,
  pppController,
  firewallController,
  extraController,
  dhcpController,
  poolController,
  logsController,
  toolsController,
  systemUsersController,
  notificationsController,
};