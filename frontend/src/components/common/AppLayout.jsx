import { useState, useEffect, useRef } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Network,
  Users2,
  Server,
  Activity,
  Wrench,
  Settings,
  LogOut,
  ChevronLeft,
  Bell,
  User,
  Layers,
  Router,
  SlidersHorizontal,
} from "lucide-react";
import useAuthStore from "../../store/authStore";
import api from "../../services/api";

const NAV_ITEMS = [
  { path: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { path: "interfaces", icon: Network, label: "Interfaces" },
  { path: "ppp", icon: Users2, label: "PPP" },
  { path: "firewall", icon: SlidersHorizontal, label: "Advanced" },
  { path: "pools", icon: Layers, label: "IP Pools" },
  { path: "dhcp", icon: Server, label: "DHCP" },
  { path: "logs", icon: Activity, label: "Logs" },
  { path: "tools", icon: Wrench, label: "Tools" },
  { path: "settings", icon: Settings, label: "Settings" },
];

export default function AppLayout({ children }) {
  const { routerId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [routerName, setRouterName] = useState("");
  const [routerStatus, setRouterStatus] = useState("unknown");

  const navLockRef = useRef(false);

  const goPage = (path) => {
    if (navLockRef.current) return;

    if (!routerId || routerId === "undefined") {
      navigate("/routers");
      return;
    }

    navLockRef.current = true;
    navigate(`/routers/${routerId}/${path}`);

    setTimeout(() => {
      navLockRef.current = false;
    }, 350);
  };

  useEffect(() => {
    if (!routerId || routerId === "undefined") {
      setRouterName("MikroTik Panel");
      setRouterStatus("unknown");
      return;
    }

    let cancelled = false;

    api
      .get(`/routers/${routerId}`)
      .then((r) => {
        if (cancelled) return;
        setRouterName(r.data?.name || "MikroTik Panel");
        setRouterStatus(r.data?.status || "unknown");
      })
      .catch(() => {
        if (cancelled) return;
        setRouterName("MikroTik Panel");
        setRouterStatus("unknown");
      });

    return () => {
      cancelled = true;
    };
  }, [routerId]);

  useEffect(() => {
    let cancelled = false;

    api
      .get("/notifications")
      .then((r) => {
        if (!cancelled) setNotifications(r.data || []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const activePath = location.pathname.split("/").pop();
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const isAdmin = user?.role === "superadmin" || user?.role === "admin";

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Sidebar */}
      <aside className="sidebar flex flex-col">
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
            <Router className="w-4 h-4 text-blue-400" />
          </div>

          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100 truncate">
              {routerName || "MikroTik Panel"}
            </div>

            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`status-dot ${routerStatus || "unknown"}`} />
              <span className="text-xs text-slate-500 capitalize">
                {routerStatus || "unknown"}
              </span>
            </div>
          </div>
        </div>

        {/* Back to routers */}
        <div className="px-2 pt-3">
          <button
            type="button"
            onClick={() => navigate("/routers")}
            className="nav-item w-full text-blue-400 hover:text-blue-300"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>All Routers</span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map(({ path, icon: Icon, label }) => (
            <button
              key={path}
              type="button"
              onClick={() => goPage(path)}
              className={`nav-item w-full text-left ${
                activePath === path ? "active" : ""
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Topbar */}
      <header className="topbar">
        <div className="flex items-center gap-4">
          <h1 className="text-sm font-semibold text-slate-300 capitalize">
            {activePath.replace(/-/g, " ")}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifs((v) => !v)}
              className="btn-icon relative"
            >
              <Bell className="w-4 h-4" />

              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 rounded-full text-[10px] flex items-center justify-center text-white font-bold">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-10 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                  <span className="text-sm font-semibold">Notifications</span>

                  <button
                    type="button"
                    onClick={async () => {
                      await api.put("/notifications/read");
                      setNotifications((n) =>
                        n.map((x) => ({ ...x, is_read: true })),
                      );
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    Mark all read
                  </button>
                </div>

                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="text-center py-8 text-slate-500 text-sm">
                      No notifications
                    </div>
                  ) : (
                    notifications.slice(0, 10).map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 border-b border-slate-800 ${
                          !n.is_read ? "bg-slate-800/40" : ""
                        }`}
                      >
                        <div className="text-sm font-medium text-slate-200">
                          {n.title}
                        </div>

                        <div className="text-xs text-slate-500 mt-0.5">
                          {n.message}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Users button */}
          {(user?.role === "superadmin" || user?.role === "admin") && (
            <button
              type="button"
              onClick={() => goPage("users")}
              className={`btn-icon ${
                activePath === "users"
                  ? "text-blue-400 bg-blue-600/15 border border-blue-500/20"
                  : ""
              }`}
              title="Users"
            >
              <User className="w-4 h-4" />
            </button>
          )}

          {/* User info */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700">
            <div className="w-6 h-6 rounded-full bg-blue-600/30 flex items-center justify-center text-xs font-semibold text-blue-400">
              {user?.username?.charAt(0).toUpperCase()}
            </div>

            <span className="text-sm text-slate-300">{user?.username}</span>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-icon text-slate-400 hover:text-red-400"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="page-content">{children}</main>
    </div>
  );
}
