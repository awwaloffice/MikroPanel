import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  RefreshCw,
  Router,
  Wifi,
  WifiOff,
  LogOut,
  Trash2,
  Users,
  Edit,
  Key,
  Shield,
  Server,
  Database,
  Activity,
  Settings,
  Save,
  Terminal,
  Play,
  CheckCircle,
  XCircle,
  Upload,
  FileSpreadsheet,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";
import useAuthStore from "../store/authStore";

function splitWords(value) {
  const text = String(value || "—");

  if (text === "—") return ["—"];

  const parts = text.split(" ");
  const mid = Math.ceil(parts.length / 2);

  return [parts.slice(0, mid).join(" "), parts.slice(mid).join(" ")].filter(
    Boolean,
  );
}

function StatusBadge({ status }) {
  const map = {
    online: "badge-green",
    offline: "badge-gray",
    error: "badge-red",
    unknown: "badge-yellow",
  };

  return (
    <span className={map[status] || "badge-gray"}>{status || "unknown"}</span>
  );
}

function AddRouterModal({ onClose, onSave }) {
  const [form, setForm] = useState({
    name: "",
    ip_address: "",
    api_port: 8728,
    api_username: "admin",
    api_password: "",
    description: "",
    group_tag: "",
  });

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal">
        <div className="modal-header">
          <h2 className="font-semibold text-slate-100">Add Router</h2>
          <button type="button" onClick={onClose} className="btn-icon">
            <span className="text-lg">×</span>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="form-label">Router Name *</label>
                <input
                  className="input"
                  placeholder="Core Router 01"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label className="form-label">IP Address *</label>
                <input
                  className="input"
                  placeholder="192.168.1.1"
                  value={form.ip_address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, ip_address: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label className="form-label">API Port</label>
                <input
                  className="input"
                  type="number"
                  value={form.api_port}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      api_port: parseInt(e.target.value, 10),
                    }))
                  }
                />
              </div>

              <div>
                <label className="form-label">API Username *</label>
                <input
                  className="input"
                  placeholder="admin"
                  value={form.api_username}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, api_username: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label className="form-label">API Password *</label>
                <input
                  className="input"
                  type="password"
                  placeholder="••••••••"
                  value={form.api_password}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, api_password: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label className="form-label">Group / Tag</label>
                <input
                  className="input"
                  placeholder="core, edge, branch"
                  value={form.group_tag}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, group_tag: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">Description</label>
                <input
                  className="input"
                  placeholder="Optional"
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Adding..." : "Add Router"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const ROLES = ["superadmin", "admin", "write", "readonly"];

function RoleBadge({ role }) {
  const map = {
    superadmin: "badge-red",
    admin: "badge-blue",
    write: "badge-green",
    readonly: "badge-gray",
  };

  return (
    <span className={map[role] || "badge-gray"}>{role || "readonly"}</span>
  );
}

function UserModal({ panelUser, currentUser, onClose, onSave }) {
  const isEdit = Boolean(panelUser?.id);

  const [form, setForm] = useState(
    panelUser
      ? {
          ...panelUser,
          full_name: panelUser.full_name || panelUser.fullName || "",
          is_active: panelUser.is_active !== false,
        }
      : {
          username: "",
          email: "",
          password: "",
          full_name: "",
          role: "readonly",
          is_active: true,
        },
  );

  const [saving, setSaving] = useState(false);
  const canUseSuperadmin = currentUser?.role === "superadmin";
  const availableRoles = canUseSuperadmin
    ? ROLES
    : ROLES.filter((role) => role !== "superadmin");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="modal max-w-xl">
        <div className="modal-header">
          <h2 className="font-semibold text-slate-100">
            {isEdit ? "Edit Panel User" : "Add Panel User"}
          </h2>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn-icon"
          >
            <span className="text-lg">×</span>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">Username *</label>
                <input
                  className="input"
                  value={form.username || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, username: e.target.value }))
                  }
                  required
                  disabled={isEdit}
                />
              </div>

              <div>
                <label className="form-label">Full Name</label>
                <input
                  className="input"
                  value={form.full_name || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, full_name: e.target.value }))
                  }
                />
              </div>

              <div className="col-span-2">
                <label className="form-label">Email *</label>
                <input
                  className="input"
                  type="email"
                  value={form.email || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, email: e.target.value }))
                  }
                  required
                />
              </div>

              {!isEdit && (
                <div className="col-span-2">
                  <label className="form-label">Password *</label>
                  <input
                    className="input"
                    type="password"
                    value={form.password || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, password: e.target.value }))
                    }
                    required
                    minLength={8}
                  />
                </div>
              )}

              <div>
                <label className="form-label">Role *</label>
                <select
                  className="select"
                  value={form.role || "readonly"}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, role: e.target.value }))
                  }
                >
                  {availableRoles.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400 leading-5">
                <strong className="text-slate-300">write</strong> role can
                change router configuration only. It cannot manage panel users,
                add/delete routers, bulk add routers, or run superadmin raw
                batch terminal.
              </div>

              {isEdit && (
                <div className="flex items-end">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded"
                      checked={form.is_active !== false}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          is_active: e.target.checked,
                        }))
                      }
                    />
                    <span className="text-sm text-slate-400">Active</span>
                  </label>
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn-secondary"
            >
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : isEdit ? "Update User" : "Create User"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ResetPasswordModal({ panelUser, onClose }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      await api.put(`/users/${panelUser.id}/reset-password`, {
        newPassword: password,
      });
      toast.success("Password reset successfully");
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || "Password reset failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="modal max-w-sm">
        <div className="modal-header">
          <h2 className="font-semibold text-slate-100">Reset Password</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn-icon"
          >
            <span className="text-lg">×</span>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <p className="text-sm text-slate-400 mb-4">
              Reset password for{" "}
              <strong className="text-slate-200">{panelUser.username}</strong>
            </p>

            <input
              className="input"
              type="password"
              placeholder="New password, minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <div className="modal-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn-secondary"
            >
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Resetting..." : "Reset Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PanelUsersModal({ currentUser, onClose }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [userModal, setUserModal] = useState(null);
  const [resetUser, setResetUser] = useState(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState(null);

  const canDeleteUsers = currentUser?.role === "superadmin";

  const fetchUsers = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      params.set("limit", "200");

      const res = await api.get(`/users?${params}`);
      setUsers(Array.isArray(res.data?.users) ? res.data.users : []);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const saveUser = async (form) => {
    try {
      if (form.id) {
        await api.put(`/users/${form.id}`, {
          email: form.email,
          full_name: form.full_name,
          role: form.role,
          is_active: form.is_active !== false,
        });
        toast.success("User updated");
      } else {
        await api.post("/users", {
          username: form.username,
          email: form.email,
          password: form.password,
          full_name: form.full_name,
          role: form.role,
          is_active: true,
        });
        toast.success("User created");
      }

      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.error || "Save user failed");
      throw err;
    }
  };

  const deleteUserNow = async () => {
    try {
      await api.delete(`/users/${deleteUserTarget.id}`);
      toast.success("User deleted");
      setDeleteUserTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.error || "Delete user failed");
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="modal-header">
          <div>
            <h2 className="font-semibold text-slate-100">
              Panel User Management
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Add, edit, reset password, activate/deactivate and delete panel
              login users.
            </p>
          </div>

          <button type="button" onClick={onClose} className="btn-icon">
            <span className="text-lg">×</span>
          </button>
        </div>

        <div className="modal-body overflow-y-auto">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1 min-w-[240px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                className="input pl-9"
                placeholder="Search users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              onClick={fetchUsers}
              className="btn-icon"
              title="Refresh users"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={() => setUserModal({})}
              className="btn-primary ml-auto"
            >
              <Plus className="w-4 h-4" />
              Add User
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                    User
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                    Role
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                    Status
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                    Last Login
                  </th>
                  <th className="text-right px-4 py-3 text-slate-400 font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  [...Array(4)].map((_, index) => (
                    <tr key={index}>
                      <td colSpan={5} className="px-4 py-5">
                        <div className="h-4 bg-slate-800 rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-12 text-center text-slate-500"
                    >
                      No users found
                    </td>
                  </tr>
                ) : (
                  users.map((item) => {
                    const isSelf = item.id === currentUser?.id;
                    const isSuperadminUser = item.role === "superadmin";
                    const canEditThisUser =
                      currentUser?.role === "superadmin" || !isSuperadminUser;
                    const canDeleteThisUser = canDeleteUsers && !isSelf;

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-slate-800/70 last:border-0"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-300 font-bold">
                              {item.username?.charAt(0)?.toUpperCase() || "U"}
                            </div>

                            <div>
                              <div className="font-semibold text-slate-200">
                                {item.username}
                                {isSelf && (
                                  <span className="ml-2 text-xs text-blue-400">
                                    you
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500">
                                {item.email || "—"}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <RoleBadge role={item.role} />
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={
                              item.is_active === false
                                ? "badge-red"
                                : "badge-green"
                            }
                          >
                            {item.is_active === false ? "Disabled" : "Active"}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-xs text-slate-500 font-mono">
                          {item.last_login
                            ? new Date(item.last_login).toLocaleString()
                            : "Never"}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setUserModal(item)}
                              disabled={!canEditThisUser}
                              className="btn-icon text-blue-400 disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Edit user"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setResetUser(item)}
                              disabled={!canEditThisUser}
                              className="btn-icon text-amber-400 disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Reset password"
                            >
                              <Key className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteUserTarget(item)}
                              disabled={!canDeleteThisUser}
                              className="btn-icon text-red-400 disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Delete user"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>
        </div>
      </div>

      {userModal && (
        <UserModal
          panelUser={userModal.id ? userModal : null}
          currentUser={currentUser}
          onClose={() => setUserModal(null)}
          onSave={saveUser}
        />
      )}

      {resetUser && (
        <ResetPasswordModal
          panelUser={resetUser}
          onClose={() => setResetUser(null)}
        />
      )}

      {deleteUserTarget && (
        <div className="modal-overlay">
          <div className="modal max-w-sm">
            <div className="modal-header">
              <h2 className="font-semibold text-red-400">Delete User</h2>
            </div>

            <div className="modal-body">
              <p className="text-slate-300">
                Are you sure you want to delete{" "}
                <strong className="text-white">
                  {deleteUserTarget.username}
                </strong>
                ? This cannot be undone.
              </p>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={() => setDeleteUserTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={deleteUserNow}
                className="btn-danger bg-red-600 text-white hover:bg-red-500"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ActivityAuditModal({ onClose }) {
  const [logs, setLogs] = useState([]);
  const [modules, setModules] = useState([]);
  const [actions, setActions] = useState([]);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState({
    auto_delete: true,
    retention_days: 90,
    max_logs: 5000,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const formatTime = (value) => {
    if (!value) return "—";

    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  };

  const titleCase = (value) =>
    String(value || "")
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const formatDetails = (item) => {
    if (item?.human_details) return item.human_details;

    const details = item?.details;
    if (!details) return "No details available";

    if (typeof details === "string") return details;

    const body = details.body || {};
    const path = details.path || "";
    const moduleName = titleCase(item.module || details.module || "activity");
    const actionName = titleCase(item.action || details.action || "action");

    const readableParts = Object.entries(body)
      .filter(([key]) => !["password", "api_password", "token"].includes(key))
      .filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      )
      .map(([key, value]) => `${titleCase(key)}: ${String(value)}`)
      .slice(0, 8);

    if (path.includes("/interfaces/toggle")) {
      if (body.enabled === true)
        return `Interface enabled${body.id ? ` (${body.id})` : ""}`;
      if (body.enabled === false)
        return `Interface disabled${body.id ? ` (${body.id})` : ""}`;
      return "Interface enable/disable changed";
    }

    if (path.includes("/ppp/secrets")) {
      return `PPP secret ${String(item.action || "updated")
        .replace("update", "updated")
        .replace("create", "created")
        .replace(
          "delete",
          "deleted",
        )}${readableParts.length ? ` — ${readableParts.join(", ")}` : ""}`;
    }

    if (path.includes("/ppp/profiles")) {
      return `PPP profile ${String(item.action || "updated")
        .replace("update", "updated")
        .replace("create", "created")
        .replace(
          "delete",
          "deleted",
        )}${readableParts.length ? ` — ${readableParts.join(", ")}` : ""}`;
    }

    if (path.includes("/firewall/")) {
      return `Firewall rule ${String(item.action || "updated")
        .replace("update", "updated")
        .replace("create", "created")
        .replace(
          "delete",
          "deleted",
        )}${readableParts.length ? ` — ${readableParts.join(", ")}` : ""}`;
    }

    if (path.includes("/extra/queues")) {
      return `Simple queue ${String(item.action || "updated")
        .replace("update", "updated")
        .replace("create", "created")
        .replace(
          "delete",
          "deleted",
        )}${readableParts.length ? ` — ${readableParts.join(", ")}` : ""}`;
    }

    if (path.includes("/pools")) {
      return `IP pool ${String(item.action || "updated")
        .replace("update", "updated")
        .replace("create", "created")
        .replace(
          "delete",
          "deleted",
        )}${readableParts.length ? ` — ${readableParts.join(", ")}` : ""}`;
    }

    if (readableParts.length) {
      return `${moduleName} ${actionName} — ${readableParts.join(", ")}`;
    }

    return `${moduleName} ${actionName} completed successfully`;
  };

  const loadAuditSettings = useCallback(async () => {
    try {
      const res = await api.get("/audit-settings");
      if (res.data) {
        setSettings({
          auto_delete: res.data.auto_delete !== false,
          retention_days: Number(res.data.retention_days || 90),
          max_logs: Number(res.data.max_logs || 5000),
        });
      }
    } catch {
      // keep defaults
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();
      params.set("limit", "200");
      if (search) params.set("search", search);
      if (moduleFilter) params.set("module", moduleFilter);
      if (actionFilter) params.set("action", actionFilter);

      const res = await api.get(`/audit-logs?${params.toString()}`);
      setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
      setModules(Array.isArray(res.data?.modules) ? res.data.modules : []);
      setActions(Array.isArray(res.data?.actions) ? res.data.actions : []);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to load activity audit");
    } finally {
      setLoading(false);
    }
  }, [search, moduleFilter, actionFilter]);

  useEffect(() => {
    loadAuditLogs();
    loadAuditSettings();
  }, [loadAuditLogs, loadAuditSettings]);

  const saveAuditSettings = async () => {
    setSavingSettings(true);

    try {
      const res = await api.put("/audit-settings", settings);
      setSettings(res.data.settings || settings);
      toast.success(
        `Log settings saved. ${res.data.removed || 0} old log(s) removed.`,
      );
      loadAuditLogs();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to save log settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const cleanupNow = async () => {
    setSavingSettings(true);

    try {
      const res = await api.post("/audit-logs/cleanup", settings);
      toast.success(`${res.data.removed || 0} old log(s) deleted`);
      loadAuditLogs();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to clean old logs");
    } finally {
      setSavingSettings(false);
    }
  };

  const clearAllLogs = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to delete ALL activity audit logs? This cannot be undone.",
    );

    if (!confirmed) return;

    setSavingSettings(true);

    try {
      const res = await api.delete("/audit-logs");
      toast.success(`${res.data.removed || 0} log(s) deleted`);
      setLogs([]);
      loadAuditLogs();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to clear all logs");
    } finally {
      setSavingSettings(false);
    }
  };

  const actionBadge = (action) => {
    const text = String(action || "—");
    const lower = text.toLowerCase();

    const cls = lower.includes("delete")
      ? "badge-red"
      : lower.includes("create") || lower.includes("add")
        ? "badge-green"
        : lower.includes("login")
          ? "badge-blue"
          : lower.includes("update") ||
              lower.includes("edit") ||
              lower.includes("toggle")
            ? "badge-yellow"
            : "badge-gray";

    return <span className={cls}>{titleCase(text)}</span>;
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="modal-header">
          <div>
            <h2 className="font-semibold text-slate-100">Activity Audit</h2>
            <p className="text-xs text-slate-500 mt-1">
              Human-readable user and router activity history.
            </p>
          </div>

          <button type="button" onClick={onClose} className="btn-icon">
            <span className="text-lg">×</span>
          </button>
        </div>

        <div className="modal-body overflow-y-auto">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                className="input pl-9"
                placeholder="Search user, router, action, details..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select w-44"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
            >
              <option value="">All Modules</option>
              {modules.map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </select>

            <select
              className="select w-48"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">All Actions</option>
              {actions.map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowSettings((value) => !value)}
              className="btn-secondary"
              title="Log Settings"
            >
              <Settings className="w-4 h-4" />
              Log Settings
            </button>

            <button
              type="button"
              onClick={loadAuditLogs}
              className="btn-icon"
              title="Refresh audit logs"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>

          {showSettings && (
            <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-semibold text-slate-100">Log Settings</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Auto delete old Activity Audit logs to keep db.json small.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded"
                    checked={settings.auto_delete !== false}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        auto_delete: e.target.checked,
                      }))
                    }
                  />
                  Auto delete old logs
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="form-label">Keep logs for</label>
                  <select
                    className="select"
                    value={settings.retention_days}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        retention_days: Number(e.target.value),
                      }))
                    }
                  >
                    <option value={7}>7 days</option>
                    <option value={15}>15 days</option>
                    <option value={30}>30 days</option>
                    <option value={60}>60 days</option>
                    <option value={90}>90 days</option>
                    <option value={180}>180 days</option>
                    <option value={365}>1 year</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">Maximum log rows</label>
                  <select
                    className="select"
                    value={settings.max_logs}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        max_logs: Number(e.target.value),
                      }))
                    }
                  >
                    <option value={500}>500 rows</option>
                    <option value={1000}>1,000 rows</option>
                    <option value={3000}>3,000 rows</option>
                    <option value={5000}>5,000 rows</option>
                    <option value={10000}>10,000 rows</option>
                    <option value={20000}>20,000 rows</option>
                  </select>
                </div>

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={saveAuditSettings}
                    disabled={savingSettings}
                    className="btn-primary"
                  >
                    {savingSettings ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Save
                  </button>

                  <button
                    type="button"
                    onClick={cleanupNow}
                    disabled={savingSettings}
                    className="btn-secondary"
                  >
                    Clean Now
                  </button>

                  <button
                    type="button"
                    onClick={clearAllLogs}
                    disabled={savingSettings}
                    className="btn-danger bg-red-600 text-white hover:bg-red-500"
                  >
                    Clear All Logs
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-900/80 border-b border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold whitespace-nowrap">
                    Time
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold whitespace-nowrap">
                    User
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold whitespace-nowrap">
                    Router
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold whitespace-nowrap">
                    Module
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold whitespace-nowrap">
                    Action
                  </th>
                  <th className="text-left px-4 py-3 text-slate-400 font-semibold whitespace-nowrap">
                    Activity Details
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-14 text-center text-slate-500"
                    >
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3" />
                      Loading activity audit...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-14 text-center text-slate-500"
                    >
                      No audit history found
                    </td>
                  </tr>
                ) : (
                  logs.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-slate-800/70 last:border-0 align-top"
                    >
                      <td className="px-4 py-3 text-slate-400 font-mono text-xs whitespace-nowrap">
                        {formatTime(item.created_at)}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-200">
                          {item.username || "System"}
                        </div>
                        {item.user_email && (
                          <div className="text-xs text-slate-500">
                            {item.user_email}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-200">
                          {item.router_name || "—"}
                        </div>
                        {item.router_ip && (
                          <div className="text-xs text-slate-500 font-mono">
                            {item.router_ip}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-300">
                        {titleCase(item.module || "—")}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {actionBadge(item.action)}
                      </td>

                      <td className="px-4 py-3 min-w-[360px] max-w-[620px]">
                        <div className="text-sm text-slate-300 leading-6">
                          {formatDetails(item)}
                        </div>
                        {item.ip_address && (
                          <div className="text-xs text-slate-600 mt-1 font-mono">
                            IP: {item.ip_address}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function BulkRouterAddModal({ onClose, onImported }) {
  const [fileName, setFileName] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);

  const validRows = preview?.rows?.filter((row) => row.valid) || [];
  const invalidRows = preview?.rows?.filter((row) => !row.valid) || [];

  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result || "");
        resolve(result.includes(",") ? result.split(",")[1] : result);
      };

      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  const handleFile = async (file) => {
    if (!file) return;

    const lower = file.name.toLowerCase();

    if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
      toast.error("Only CSV or XLSX file allowed");
      return;
    }

    setFileName(file.name);
    setPreview(null);
    setLoadingPreview(true);

    try {
      const base64 = await readFileAsBase64(file);
      setFileBase64(base64);

      const res = await api.post("/routers/bulk-preview", {
        fileName: file.name,
        fileBase64: base64,
      });

      setPreview(res.data);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to read file");
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleImport = async () => {
    if (!fileBase64 || !fileName) {
      toast.error("Upload file first");
      return;
    }

    if (validRows.length === 0) {
      toast.error("No valid router row found");
      return;
    }

    setImporting(true);

    try {
      const res = await api.post("/routers/bulk-import", {
        fileName,
        fileBase64,
      });

      toast.success(`Imported ${res.data?.imported || 0} router(s)`);
      onImported?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || "Bulk import failed");
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const csv = [
      "name,ip_address,api_port,api_username,api_password,group_tag,description",
      "Core Router 01,192.168.1.1,8728,admin,password123,core,Main core router",
      "Branch Router 01,192.168.10.1,8728,admin,password123,branch,Branch office router",
    ].join("\\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = "mikrotik-router-bulk-template.csv";
    a.click();

    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) =>
        e.target === e.currentTarget &&
        !importing &&
        !loadingPreview &&
        onClose()
      }
    >
      <div className="modal max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="modal-header">
          <div>
            <h2 className="font-semibold text-slate-100 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-400" />
              Bulk Router Add
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Upload CSV or Excel XLSX file, preview, then import routers.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={importing || loadingPreview}
            className="btn-icon"
          >
            <span className="text-lg">×</span>
          </button>
        </div>

        <div className="modal-body overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <label className="lg:col-span-2 rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 hover:border-blue-500/50 transition p-6 cursor-pointer">
              <input
                type="file"
                className="hidden"
                accept=".csv,.xlsx"
                disabled={loadingPreview || importing}
                onChange={(e) => handleFile(e.target.files?.[0])}
              />

              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-300">
                  <Upload className="w-6 h-6" />
                </div>

                <div>
                  <div className="font-semibold text-slate-100">
                    {fileName || "Click to upload CSV / XLSX file"}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Required columns: name, ip_address, api_username,
                    api_password
                  </div>
                </div>
              </div>
            </label>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="text-xs text-slate-500">Preview Summary</div>

              <div className="grid grid-cols-3 gap-2 mt-4">
                <div>
                  <div className="text-2xl font-bold text-slate-100">
                    {preview?.total || 0}
                  </div>
                  <div className="text-xs text-slate-500">Rows</div>
                </div>

                <div>
                  <div className="text-2xl font-bold text-emerald-400">
                    {validRows.length}
                  </div>
                  <div className="text-xs text-slate-500">Valid</div>
                </div>

                <div>
                  <div className="text-2xl font-bold text-red-400">
                    {invalidRows.length}
                  </div>
                  <div className="text-xs text-slate-500">Invalid</div>
                </div>
              </div>

              <button
                type="button"
                onClick={downloadTemplate}
                className="btn-secondary w-full mt-4"
              >
                Download CSV Template
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-sm font-semibold text-slate-200 mb-2">
              Supported columns
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 text-xs text-slate-400 font-mono">
              <span>name *</span>
              <span>ip_address *</span>
              <span>api_port</span>
              <span>api_username *</span>
              <span>api_password *</span>
              <span>group_tag</span>
              <span>description</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900/80 border-b border-slate-800">
              <div className="font-semibold text-slate-200">Import Preview</div>

              {loadingPreview && (
                <div className="text-xs text-blue-300 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Reading file...
                </div>
              )}
            </div>

            {!preview ? (
              <div className="py-14 text-center text-slate-500 text-sm">
                Upload a CSV or XLSX file to preview routers.
              </div>
            ) : preview.rows.length === 0 ? (
              <div className="py-14 text-center text-slate-500 text-sm">
                No router rows found in this file.
              </div>
            ) : (
              <div className="max-h-[360px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-950/80 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Row
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Router
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        IP / Port
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Login
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Group
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Status
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {preview.rows.slice(0, 200).map((row) => (
                      <tr
                        key={row.rowNumber}
                        className="border-t border-slate-800/70 align-top"
                      >
                        <td className="px-4 py-3 font-mono text-slate-500">
                          {row.rowNumber}
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-200">
                            {row.data?.name || "—"}
                          </div>
                          <div className="text-xs text-slate-500">
                            {row.data?.description || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono text-slate-300">
                          {row.data?.ip_address || "—"}:
                          {row.data?.api_port || 8728}
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-mono text-slate-300">
                            {row.data?.api_username || "—"}
                          </div>
                          <div className="text-xs text-slate-500">
                            password{" "}
                            {row.data?.api_password ? "set" : "missing"}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-slate-300">
                          {row.data?.group_tag || "—"}
                        </td>

                        <td className="px-4 py-3">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold">
                              <CheckCircle className="w-3.5 h-3.5" /> Ready
                            </span>
                          ) : (
                            <div>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-xs font-semibold">
                                <XCircle className="w-3.5 h-3.5" /> Invalid
                              </span>

                              <div className="text-xs text-red-300 mt-2 max-w-xs">
                                {row.errors.join(", ")}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {preview.rows.length > 200 && (
                  <div className="px-4 py-3 text-xs text-slate-500 border-t border-slate-800">
                    Showing first 200 rows only.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            onClick={onClose}
            disabled={importing || loadingPreview}
            className="btn-secondary"
          >
            Close
          </button>

          <button
            type="button"
            onClick={handleImport}
            disabled={
              importing || loadingPreview || !preview || validRows.length === 0
            }
            className="btn-primary"
          >
            {importing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            {importing
              ? "Importing..."
              : `Import ${validRows.length} Router(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}

function BatchRouterManagementModal({ routers, groups, onClose }) {
  const [selectedGroup, setSelectedGroup] = useState("__all__");
  const [selectedIds, setSelectedIds] = useState(() =>
    routers.map((item) => item.id),
  );
  const [command, setCommand] = useState("");
  const [confirmDanger, setConfirmDanger] = useState(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState([]);
  const [activeResultRouterId, setActiveResultRouterId] = useState(null);

  const visibleRouters =
    selectedGroup === "__all__"
      ? routers
      : routers.filter((router) => router.group_tag === selectedGroup);

  const selectedRouters = routers.filter((router) =>
    selectedIds.includes(router.id),
  );

  const activeResult =
    results.find((item) => item.routerId === activeResultRouterId) ||
    results[0] ||
    null;

  const formatOutput = (output) => {
    if (output === undefined || output === null) return "No output";

    if (typeof output === "string") return output;

    try {
      return JSON.stringify(output, null, 2);
    } catch {
      return String(output);
    }
  };

  const selectVisibleRouters = () => {
    setSelectedIds(visibleRouters.map((router) => router.id));
  };

  const clearSelectedRouters = () => {
    setSelectedIds([]);
  };

  const toggleRouter = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleGroupChange = (value) => {
    setSelectedGroup(value);

    const groupRouters =
      value === "__all__"
        ? routers
        : routers.filter((router) => router.group_tag === value);

    setSelectedIds(groupRouters.map((router) => router.id));
  };

  const runCommand = async () => {
    const finalCommand = String(command || "").trim();

    if (!finalCommand) {
      toast.error("Command required");
      return;
    }

    if (selectedRouters.length === 0) {
      toast.error("Select at least one router");
      return;
    }

    if (!confirmDanger) {
      toast.error("Please confirm dangerous command execution first");
      return;
    }

    setRunning(true);
    setResults([]);
    setActiveResultRouterId(null);

    const nextResults = [];

    for (const router of selectedRouters) {
      const startTime = new Date().toISOString();

      const pendingRow = {
        routerId: router.id,
        routerName: router.name,
        ip: router.ip_address,
        status: "running",
        command: finalCommand,
        output: "Running...",
        startedAt: startTime,
        finishedAt: "",
      };

      nextResults.push(pendingRow);
      if (!activeResultRouterId && nextResults.length === 1) {
        setActiveResultRouterId(router.id);
      }
      setResults([...nextResults]);

      try {
        const res = await api.post(`/routers/${router.id}/tools/raw-terminal`, {
          command: finalCommand,
          confirmDanger: true,
        });

        pendingRow.status = "success";
        pendingRow.output = formatOutput(res.data?.output ?? res.data);
        pendingRow.finishedAt = new Date().toISOString();
      } catch (err) {
        pendingRow.status = "failed";
        pendingRow.output =
          err.response?.data?.error || err.message || "Command failed";
        pendingRow.finishedAt = new Date().toISOString();
      }

      setResults([...nextResults]);
    }

    setRunning(false);
    toast.success("Batch command finished");
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !running && onClose()}
    >
      <div className="modal max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="modal-header">
          <div>
            <h2 className="font-semibold text-slate-100">
              Batch Router Management
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Run any RouterOS command on selected routers. Superadmin only.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="btn-icon"
          >
            <span className="text-lg">×</span>
          </button>
        </div>

        <div className="modal-body overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <label className="form-label">Select Router Group</label>
              <select
                className="select"
                value={selectedGroup}
                onChange={(e) => handleGroupChange(e.target.value)}
                disabled={running}
              >
                <option value="__all__">All Routers</option>
                {groups.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4">
              <div className="text-xs text-slate-500">Selected Routers</div>
              <div className="text-2xl font-bold text-slate-100 mt-1">
                {selectedRouters.length}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4">
              <div className="text-xs text-slate-500">Visible Routers</div>
              <div className="text-2xl font-bold text-slate-100 mt-1">
                {visibleRouters.length}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <label className="form-label mb-0">Routers</label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectVisibleRouters}
                  disabled={running}
                  className="btn-secondary text-xs px-3 py-1.5"
                >
                  Select Visible
                </button>

                <button
                  type="button"
                  onClick={clearSelectedRouters}
                  disabled={running}
                  className="btn-secondary text-xs px-3 py-1.5"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-64 overflow-y-auto pr-1">
              {visibleRouters.map((router) => {
                const selected = selectedIds.includes(router.id);

                return (
                  <button
                    key={router.id}
                    type="button"
                    onClick={() => toggleRouter(router.id)}
                    disabled={running}
                    className={`text-left rounded-xl border p-3 transition ${
                      selected
                        ? "bg-blue-500/10 border-blue-500/40"
                        : "bg-slate-900/60 border-slate-800 hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                          selected
                            ? "bg-blue-500/15 border-blue-500/40 text-blue-300"
                            : "bg-slate-800 border-slate-700 text-slate-500"
                        }`}
                      >
                        {selected ? "✓" : "—"}
                      </div>

                      <div className="min-w-0">
                        <div className="font-semibold text-slate-200 truncate">
                          {router.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono truncate">
                          {router.ip_address}:{router.api_port || 8728}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="form-label">Terminal Command</label>

            <div className="rounded-2xl overflow-hidden border border-slate-800 bg-[#020617] shadow-[0_0_0_1px_rgba(15,23,42,0.4),0_20px_50px_rgba(2,6,23,0.45)]">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/80">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-400/80" />
                  <span className="w-3 h-3 rounded-full bg-amber-400/80" />
                  <span className="w-3 h-3 rounded-full bg-emerald-400/80" />
                </div>

                <div className="text-xs text-slate-400 font-medium">
                  RouterOS Terminal
                </div>

                <div className="text-[11px] text-slate-500 font-mono">
                  {selectedRouters.length} selected
                </div>
              </div>

              <div className="px-4 pt-3">
                <div className="text-xs text-emerald-400 font-mono mb-2">
                  admin@panel:~$ run-routeros-command
                </div>
              </div>

              <div className="px-4 pb-4">
                <textarea
                  className="w-full min-h-[130px] resize-y rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm font-mono text-emerald-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40"
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  disabled={running}
                  spellCheck={false}
                  placeholder="Example: /ip service disable telnet"
                />
              </div>
            </div>

            <div className="mt-2 text-xs text-slate-500 font-mono">
              Type the command exactly like MikroTik terminal syntax.
            </div>
            <label className="mt-3 flex items-start gap-3 rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-200 leading-6 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded"
                checked={confirmDanger}
                onChange={(e) => setConfirmDanger(e.target.checked)}
                disabled={running}
              />
              <span>
                I understand this can change, remove, reboot, or break selected
                MikroTik routers. Run this command exactly as typed on all
                selected routers.
              </span>
            </label>
          </div>

          <div className="rounded-2xl border border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900/80 border-b border-slate-800">
              <div className="font-semibold text-slate-200">Result Log</div>
              <div className="text-xs text-slate-500">
                Success:{" "}
                {results.filter((item) => item.status === "success").length} ·
                Failed:{" "}
                {results.filter((item) => item.status === "failed").length}
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto">
              {results.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-sm">
                  No command result yet
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-950/80 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Router
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        Status
                      </th>
                      <th className="text-left px-4 py-3 text-slate-400 font-semibold">
                        View
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {results.map((item) => {
                      const active = activeResult?.routerId === item.routerId;

                      return (
                        <tr
                          key={item.routerId}
                          onClick={() => setActiveResultRouterId(item.routerId)}
                          className={`border-t border-slate-800/70 align-top cursor-pointer transition ${
                            active ? "bg-blue-500/10" : "hover:bg-slate-900/70"
                          }`}
                        >
                          <td className="px-4 py-3 min-w-[180px]">
                            <div className="font-semibold text-slate-200">
                              {item.routerName}
                            </div>
                            <div className="text-xs text-slate-500 font-mono">
                              {item.ip}
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            {item.status === "success" && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold">
                                <CheckCircle className="w-3.5 h-3.5" /> Success
                              </span>
                            )}

                            {item.status === "failed" && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-xs font-semibold">
                                <XCircle className="w-3.5 h-3.5" /> Failed
                              </span>
                            )}

                            {item.status === "running" && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-300 text-xs font-semibold">
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />{" "}
                                Running
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs ${
                                active
                                  ? "border-blue-500/40 bg-blue-500/10 text-blue-300"
                                  : "border-slate-700 bg-slate-900/60 text-slate-400"
                              }`}
                            >
                              {active ? "Showing" : "Click to view"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-slate-800 bg-[#020617] shadow-[0_0_0_1px_rgba(15,23,42,0.4),0_20px_50px_rgba(2,6,23,0.35)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/80">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-red-400/80" />
                <span className="w-3 h-3 rounded-full bg-amber-400/80" />
                <span className="w-3 h-3 rounded-full bg-emerald-400/80" />
              </div>

              <div className="text-xs text-slate-400 font-medium">
                {activeResult
                  ? `${activeResult.routerName} terminal output`
                  : "Terminal output"}
              </div>

              <div className="text-[11px] text-slate-500 font-mono">
                {activeResult?.ip || "no-router"}
              </div>
            </div>

            <div className="px-4 pt-3">
              <div className="text-xs text-emerald-400 font-mono mb-2">
                {activeResult
                  ? `admin@${activeResult.routerName}:~$ ${activeResult.command}`
                  : "admin@panel:~$ waiting-for-result"}
              </div>
            </div>

            <pre
              className={`min-h-[220px] max-h-[380px] overflow-auto px-4 pb-4 text-xs font-mono leading-6 whitespace-pre-wrap break-words ${
                activeResult?.status === "failed"
                  ? "text-red-200"
                  : "text-emerald-200"
              }`}
            >
              {activeResult
                ? activeResult.output
                : "Run a command, then click a router row to view its output here."}
            </pre>
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="btn-secondary"
          >
            Close
          </button>

          <button
            type="button"
            onClick={runCommand}
            disabled={
              running ||
              selectedRouters.length === 0 ||
              !String(command).trim() ||
              !confirmDanger
            }
            className="btn-primary"
          >
            {running ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {running ? "Running..." : "Run Command"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function RouterListPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const [routers, setRouters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [groupOptions, setGroupOptions] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showPanelUsers, setShowPanelUsers] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [showBatchManagement, setShowBatchManagement] = useState(false);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [connectingId, setConnectingId] = useState(null);
  const [routerLoginStage, setRouterLoginStage] = useState("");
  const [routerLoginName, setRouterLoginName] = useState("");

  const fetchRouters = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      if (groupFilter) params.set("group", groupFilter);

      const res = await api.get(`/routers?${params}`);
      const list = Array.isArray(res.data?.routers) ? res.data.routers : [];

      setRouters(list);

      setGroupOptions((prev) => {
        const groups = new Set(prev);

        list.forEach((router) => {
          if (router.group_tag) groups.add(router.group_tag);
        });

        return Array.from(groups).sort((a, b) => a.localeCompare(b));
      });
    } catch (err) {
      toast.error("Failed to load routers");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, groupFilter]);

  useEffect(() => {
    fetchRouters();
  }, [fetchRouters]);

  const handleConnect = async (id) => {
    const router = routers.find((r) => r.id === id);

    setConnectingId(id);
    setRouterLoginName(router?.name || "Router");
    setRouterLoginStage("Checking router information...");

    try {
      setRouterLoginStage("Connecting to MikroTik API...");
      await api.post(`/routers/${id}/connect`);

      setRouterLoginStage("Loading identity and system data...");
      await fetchRouters();

      setRouterLoginStage("Preparing router dashboard...");
      await new Promise((resolve) => setTimeout(resolve, 500));

      toast.success("Connected!");
      navigate(`/routers/${id}/dashboard`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Connection failed");
      setConnectingId(null);
      setRouterLoginStage("");
      setRouterLoginName("");
    }
  };

  const handleRefreshInfo = async (id) => {
    try {
      await api.post(`/routers/${id}/connect`);
      toast.success("Router info refreshed");
      fetchRouters();
    } catch (err) {
      toast.error(err.response?.data?.error || "Refresh failed");
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/routers/${deleteTarget.id}`);
      toast.success("Router deleted");
      setDeleteTarget(null);
      fetchRouters();
    } catch (err) {
      console.error("Router delete error:", err.response?.data || err);
      toast.error(
        err.response?.data?.error ||
          err.response?.data?.message ||
          "Delete failed",
      );
    }
  };

  const handleAdd = async (form) => {
    try {
      await api.post("/routers", form);
      toast.success("Router added");
      fetchRouters();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to add router");
      throw err;
    }
  };

  const isRealOnlineRouter = (router) => {
    const hasRouterInfo =
      router.identity ||
      router.model ||
      router.ros_version ||
      router.board_name;

    return router.status === "online" && hasRouterInfo;
  };

  const onlineCount = routers.filter(isRealOnlineRouter).length;

  return (
    <div className="min-h-screen bg-slate-950">
      {connectingId && (
        <RouterLoginLoadingOverlay
          routerName={routerLoginName}
          stage={routerLoginStage}
        />
      )}
      <header className="fixed top-0 left-0 right-0 h-14 bg-slate-900/95 backdrop-blur border-b border-slate-800 z-30 flex items-center justify-between px-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
            <Router className="w-4 h-4 text-blue-400" />
          </div>

          <span className="font-semibold text-slate-100">MikroPanel</span>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
            <span className="status-dot online" />
            <span className="text-xs text-emerald-400">
              {onlineCount} online
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700">
            <div className="w-6 h-6 rounded-full bg-blue-600/30 flex items-center justify-center text-xs font-semibold text-blue-400">
              {user?.username?.charAt(0).toUpperCase()}
            </div>

            <span className="text-sm text-slate-300">{user?.username}</span>
            <span className="text-xs text-slate-600 capitalize">
              ({user?.role})
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate("/login");
            }}
            className="btn-icon text-slate-500 hover:text-red-400"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="pt-20 px-6 pb-10 max-w-[1600px] mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-100">
            Router Management
          </h1>

          <p className="text-slate-500 mt-1">
            {routers.length} routers registered — {onlineCount} online
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="relative flex-1 min-w-[240px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              className="input pl-9"
              placeholder="Search routers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select w-44"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
          >
            <option value="">All Groups</option>
            {groupOptions.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={fetchRouters}
            className="btn-icon"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {(user?.role === "superadmin" || user?.role === "admin") && (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setShowPanelUsers(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-300 transition hover:border-red-400/50 hover:bg-red-500/15 hover:text-red-200"
                title="Manage panel login users"
              >
                <Users className="w-4 h-4" />
                Users
              </button>

              <button
                type="button"
                onClick={() => setShowAudit(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-300 transition hover:border-amber-400/50 hover:bg-amber-500/15 hover:text-amber-200"
                title="View user and router activity audit"
              >
                <Activity className="w-4 h-4" />
                Activity Audit
              </button>

              <button
                type="button"
                onClick={() => setShowBulkAdd(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm font-semibold text-sky-300 transition hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-sky-200"
                title="Bulk add routers from CSV or Excel file"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Bulk Add
              </button>

              <button
                type="button"
                onClick={() => setShowBatchManagement(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-2.5 text-sm font-semibold text-violet-300 transition hover:border-violet-400/50 hover:bg-violet-500/15 hover:text-violet-200"
                title="Run terminal command on selected routers"
              >
                <Terminal className="w-4 h-4" />
                Batch Management
              </button>

              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="btn-primary"
              >
                <Plus className="w-4 h-4" />
                Add Router
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>IP / Port</th>
                  <th>Identity</th>
                  <th>Model</th>
                  <th>ROS Version</th>
                  <th>Group</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {[...Array(6)].map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="py-6">
                      <div className="h-4 bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : routers.length === 0 ? (
          <div className="text-center py-20">
            <WifiOff className="w-12 h-12 text-slate-700 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-slate-400">
              No routers found
            </h3>
            <p className="text-slate-600 mt-1">
              Add your first router to get started
            </p>
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>IP / Port</th>
                  <th>Identity</th>
                  <th>Model</th>
                  <th>ROS Version</th>
                  <th>Group</th>
                  <th>Status</th>
                  <th className="w-[260px] text-left">Actions</th>
                </tr>
              </thead>

              <tbody>
                {routers.map((router) => {
                  const hasRouterInfo =
                    router.identity ||
                    router.model ||
                    router.ros_version ||
                    router.board_name;

                  const isOnline = isRealOnlineRouter(router);
                  const displayStatus = isOnline
                    ? "online"
                    : router.status === "online"
                      ? "unknown"
                      : router.status;
                  const isConnecting = connectingId === router.id;

                  return (
                    <tr key={router.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-300">
                            <Router size={18} />
                          </div>

                          <div className="font-semibold text-slate-100">
                            {router.name}
                          </div>
                        </div>
                      </td>

                      <td className="font-mono text-xs text-slate-400">
                        {router.ip_address || "—"}:{router.api_port || "8728"}
                      </td>

                      <td className="text-slate-300 max-w-[220px]">
                        <div className="leading-6">
                          {splitWords(router.identity).map((line, index) => (
                            <div key={index} className="truncate">
                              {line}
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="text-slate-300 max-w-[180px]">
                        <div className="leading-6">
                          {splitWords(router.model).map((line, index) => (
                            <div key={index} className="truncate">
                              {line}
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="text-slate-300">
                        {router.ros_version || "—"}
                      </td>

                      <td className="text-slate-300">
                        {router.group_tag || "—"}
                      </td>

                      <td>
                        <StatusBadge status={displayStatus} />
                      </td>

                      <td className="w-[260px]">
                        <div className="flex items-center justify-between gap-2 w-full">
                          <div>
                            <button
                              type="button"
                              onClick={() => handleConnect(router.id)}
                              disabled={isConnecting}
                              className={
                                isOnline
                                  ? "btn-success"
                                  : "inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 font-semibold transition"
                              }
                            >
                              {isConnecting ? (
                                <RefreshCw className="w-4 h-4 animate-spin" />
                              ) : isOnline ? (
                                <Wifi className="w-4 h-4" />
                              ) : null}

                              {isConnecting
                                ? "Connecting..."
                                : isOnline
                                  ? "Login"
                                  : "Connect"}
                            </button>
                          </div>
                          <div className="flex items-center gap-2 ml-auto">
                            <button
                              type="button"
                              onClick={() => handleRefreshInfo(router.id)}
                              className="btn-icon text-blue-400"
                              title="Refresh Info"
                            >
                              <RefreshCw className="w-4 h-4" />
                            </button>
                          </div>

                          {(user?.role === "superadmin" ||
                            user?.role === "admin") && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(router)}
                              className="btn-icon text-red-400"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <AddRouterModal onClose={() => setShowAdd(false)} onSave={handleAdd} />
      )}

      {showPanelUsers && (
        <PanelUsersModal
          currentUser={user}
          onClose={() => setShowPanelUsers(false)}
        />
      )}

      {showAudit && <ActivityAuditModal onClose={() => setShowAudit(false)} />}

      {showBulkAdd && (
        <BulkRouterAddModal
          onClose={() => setShowBulkAdd(false)}
          onImported={fetchRouters}
        />
      )}

      {showBatchManagement && (
        <BatchRouterManagementModal
          routers={routers}
          groups={groupOptions}
          onClose={() => setShowBatchManagement(false)}
        />
      )}

      {deleteTarget && (
        <div className="modal-overlay">
          <div className="modal max-w-sm">
            <div className="modal-header">
              <h2 className="font-semibold text-red-400">Delete Router</h2>
            </div>

            <div className="modal-body">
              <p className="text-slate-300">
                Are you sure you want to delete{" "}
                <strong className="text-white">{deleteTarget.name}</strong>?
                This cannot be undone.
              </p>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDelete}
                className="btn-danger bg-red-600 text-white hover:bg-red-500"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function RouterLoginLoadingOverlay({ routerName, stage }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/85 backdrop-blur-md">
      <div className="relative w-full max-w-sm mx-4">
        <div className="absolute -inset-8 bg-blue-600/20 rounded-full blur-3xl login-pulse-glow" />

        <div className="relative bg-slate-900/95 border border-slate-700/80 rounded-3xl p-8 shadow-2xl overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400 to-transparent" />

          <div className="flex justify-center mb-6">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-blue-500/20" />
              <div className="absolute inset-2 rounded-full border border-cyan-400/20" />
              <div className="absolute inset-0 rounded-full border-t-blue-400 border-r-transparent border-b-transparent border-l-transparent border-2 login-spin-slow" />
              <div className="absolute inset-3 rounded-full border-t-cyan-300 border-r-transparent border-b-transparent border-l-transparent border-2 login-spin-fast" />

              <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-400/30 flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.25)]">
                <Router className="w-7 h-7 text-blue-300" />
              </div>
            </div>
          </div>

          <h2 className="text-center text-lg font-semibold text-slate-100">
            Opening Router
          </h2>

          <p className="text-center text-sm text-blue-300 mt-1 font-medium">
            {routerName || "Router"}
          </p>

          <p className="text-center text-sm text-slate-400 mt-2 min-h-[20px]">
            {stage || "Preparing router session..."}
          </p>

          <div className="mt-6 space-y-3">
            <RouterLoadingStep icon={Shield} text="Checking permission" />
            <RouterLoadingStep icon={Server} text="Connecting API service" />
            <RouterLoadingStep icon={Activity} text="Reading router status" />
            <RouterLoadingStep
              icon={Database}
              text="Preparing dashboard data"
            />
          </div>

          <div className="mt-6 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-500 login-progress" />
          </div>
        </div>
      </div>
    </div>
  );
}

function RouterLoadingStep({ icon: Icon, text }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <div className="w-8 h-8 rounded-xl flex items-center justify-center border bg-blue-500/10 border-blue-400/30 text-blue-300">
        <Icon className="w-4 h-4" />
      </div>

      <span className="text-slate-300">{text}</span>

      <span className="ml-auto flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 login-dot-1" />
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 login-dot-2" />
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 login-dot-3" />
      </span>
    </div>
  );
}
