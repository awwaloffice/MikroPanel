# MikroTik Multi Router Control Panel

A modern, enterprise-grade web application to manage multiple MikroTik routers from a single centralized dashboard.

## ✨ Features

- **Multi-router management** — Add unlimited MikroTik routers
- **Realtime dashboard** — CPU, RAM, disk, uptime, health via WebSocket
- **PPP management** — Active connections, secrets, profiles
- **Firewall** — Filter, NAT, mangle rules management
- **DHCP** — Servers, leases, static bindings
- **IP Pools** — Create and manage address pools
- **System Logs** — Live log viewer with topic filtering
- **Network Tools** — Ping, traceroute, DNS lookup, web terminal
- **User management** — RBAC with superadmin / admin / readonly roles
- **JWT authentication** — Secure login with token refresh
- **Dark/light mode** — Modern glassmorphism UI

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + TailwindCSS |
| Charts | Chart.js + react-chartjs-2 |
| Realtime | Socket.IO |
| State | Zustand |
| Backend | Node.js + Express.js |
| Database | PostgreSQL |
| Auth | JWT + bcrypt |
| Router API | node-routeros (MikroTik API) |
| Container | Docker + Nginx |

---

## 🚀 Quick Start (Docker)

### Prerequisites
- Docker & Docker Compose
- MikroTik router(s) with API enabled

### 1. Clone and configure
```bash
git clone https://github.com/yourname/mikrotik-panel
cd mikrotik-panel
cp .env.example .env
# Edit .env with your secrets
nano .env
```

### 2. Start with Docker Compose
```bash
docker-compose up -d
```

### 3. Access the panel
Open http://localhost:3000

**Default credentials:**
| Username | Password | Role |
|----------|----------|------|
| superadmin | Admin@123 | Super Admin |
| admin | Admin@456 | Admin |
| viewer | Read@789 | Read Only |

> ⚠️ Change all passwords immediately after first login!

---

## 🛠️ Manual Installation (Development)

### Prerequisites
- Node.js 18+
- PostgreSQL 14+

### Backend setup
```bash
cd backend
cp .env.example .env
# Edit .env with your database credentials and secrets
npm install
node src/config/migrate.js    # Create tables
node src/config/seed.js       # Seed default users
npm run dev                   # Start dev server on :5000
```

### Frontend setup
```bash
cd frontend
npm install
npm run dev     # Vite dev server on :3000
```

---

## 🔧 MikroTik Router Setup

Enable API on your MikroTik router:

```routeros
# Enable API service
/ip service enable api
/ip service set api port=8728

# Create API user (recommended: create dedicated user)
/user add name=panel-api password=StrongPassword group=full

# (Optional) Allow API only from panel server IP
/ip firewall filter add chain=input src-address=10.0.0.1 protocol=tcp dst-port=8728 action=accept
```

For SSL API (port 8729), update `api_port` to `8729` in router settings.

---

## 📁 Folder Structure

```
mikrotik-panel/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js      # PostgreSQL pool
│   │   │   ├── migrate.js       # DB migrations
│   │   │   └── seed.js          # Initial data
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── routerController.js
│   │   │   ├── userController.js
│   │   │   └── moduleControllers.js
│   │   ├── middleware/
│   │   │   └── auth.js          # JWT + RBAC
│   │   ├── routes/
│   │   │   └── index.js         # All API routes
│   │   ├── services/
│   │   │   └── mikrotik.js      # RouterOS API
│   │   ├── utils/
│   │   │   └── logger.js        # Winston logger
│   │   └── server.js            # Express + Socket.IO
│   ├── Dockerfile
│   ├── package.json
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx
│   │   │   ├── RouterListPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── InterfacesPage.jsx
│   │   │   ├── PPPPage.jsx
│   │   │   ├── FirewallPage.jsx
│   │   │   ├── DHCPPage.jsx
│   │   │   ├── PoolsPage.jsx
│   │   │   ├── LogsPage.jsx
│   │   │   ├── ToolsPage.jsx
│   │   │   ├── UsersPage.jsx
│   │   │   └── SettingsPage.jsx
│   │   ├── components/
│   │   │   └── common/
│   │   │       └── AppLayout.jsx
│   │   ├── services/
│   │   │   ├── api.js           # Axios + interceptors
│   │   │   └── socket.js        # Socket.IO client
│   │   ├── store/
│   │   │   └── authStore.js     # Zustand auth state
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 📡 API Routes

### Authentication
| Method | Route | Description |
|--------|-------|-------------|
| POST | /api/auth/login | Login |
| POST | /api/auth/refresh | Refresh token |
| POST | /api/auth/logout | Logout |
| GET | /api/auth/me | Current user |
| PUT | /api/auth/change-password | Change password |

### Routers
| Method | Route | Description |
|--------|-------|-------------|
| GET | /api/routers | List routers |
| POST | /api/routers | Add router |
| PUT | /api/routers/:id | Update router |
| DELETE | /api/routers/:id | Delete router |
| POST | /api/routers/:id/connect | Test & connect |
| POST | /api/routers/:id/reboot | Reboot |

### Per-Router Modules
All below are prefixed with `/api/routers/:routerId`

| Module | Routes |
|--------|--------|
| Dashboard | GET /dashboard |
| Interfaces | GET /interfaces, PUT /interfaces/toggle |
| PPP Active | GET /ppp/active, DELETE /ppp/active/:id |
| PPP Secrets | CRUD /ppp/secrets |
| PPP Profiles | CRUD /ppp/profiles |
| Firewall Filter | CRUD /firewall/filter |
| Firewall NAT | CRUD /firewall/nat |
| Firewall Mangle | GET /firewall/mangle |
| DHCP Servers | GET /dhcp/servers |
| DHCP Leases | CRUD /dhcp/leases |
| IP Pools | CRUD /pools |
| Logs | GET /logs |
| Tools | POST /tools/ping, /tools/traceroute, /tools/terminal |

---

## 🔐 Security Notes

- All passwords are hashed with bcrypt (12 rounds)
- JWT tokens expire in 24h; refresh tokens in 7 days
- API rate limiting: 200 req/15min, 20 login attempts/15min
- Terminal tool only allows safe read-only commands
- CORS restricted to frontend URL
- Helmet.js for security headers
- Role-based access control on every endpoint

---

## 🌐 Production Deployment

### With Nginx reverse proxy
```nginx
server {
    listen 443 ssl;
    server_name panel.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/panel.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/panel.yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
    }
}
```

### Environment variables for production
```env
NODE_ENV=production
JWT_SECRET=<random 64-char string>
JWT_REFRESH_SECRET=<random 64-char string>
DB_PASSWORD=<strong password>
FRONTEND_URL=https://panel.yourdomain.com
```

---

## 📊 Database Schema

Key tables:
- `users` — Panel users with roles
- `routers` — Router records with credentials
- `user_router_permissions` — Per-router access per user
- `user_module_permissions` — Per-module access per user
- `router_metrics` — Time-series CPU/RAM/traffic history
- `audit_logs` — All actions logged
- `notifications` — Per-user notification feed
- `refresh_tokens` — Active JWT refresh tokens
- `backup_files` — Backup metadata
- `scheduled_backups` — Backup schedules

---

## 📝 License

MIT License — Use freely in personal and commercial projects.
