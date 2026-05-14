import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  RefreshCw,
  Plus,
  Trash2,
  Edit,
  Eye,
  EyeOff,
  UserX,
  Activity,
  Wifi,
  Gauge,
  Power,
  Server,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";

function PPPTableLoader({ colSpan = 6 }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10">
        <div className="flex flex-col items-center justify-center gap-4">
          <div className="relative w-24 h-24">
            <div className="absolute inset-0 rounded-full border border-cyan-500/20 animate-ping" />
            <div className="absolute inset-4 rounded-full border border-blue-500/30 animate-pulse" />
            <div className="absolute inset-8 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
              <RefreshCw className="w-5 h-5 text-cyan-400 animate-spin" />
            </div>
          </div>

          <div className="text-center">
            <div className="text-slate-300 font-medium">
              Connecting to PPP service
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Reading active users, secrets, profiles and servers...
            </div>
          </div>

          <div className="w-full max-w-xl space-y-2 mt-2">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 rounded-xl bg-slate-800/50 border border-slate-700/50 animate-pulse"
              />
            ))}
          </div>
        </div>
      </td>
    </tr>
  );
}

const TABS = ["active", "secrets", "profiles", "servers"];

function ConfirmModal({
  title,
  message,
  confirmText,
  danger = false,
  onCancel,
  onConfirm,
}) {
  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="modal max-w-md">
        <div className="modal-header">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onCancel} className="btn-icon">
            ×
          </button>
        </div>

        <div className="modal-body">
          <p className="text-slate-300">{message}</p>
        </div>

        <div className="modal-footer">
          <button onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={danger ? "btn-danger" : "btn-primary"}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

function PoolInput({ label, value, pools, onChange, placeholder }) {
  const [open, setOpen] = useState(false);

  const filteredPools = pools.filter(
    (pool) =>
      !value || pool.name?.toLowerCase().includes(String(value).toLowerCase()),
  );

  return (
    <div className="relative">
      <label className="form-label">{label}</label>

      <input
        className="input pr-24"
        value={value || ""}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
      />

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="absolute right-2 top-[30px] text-xs px-2 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700"
      >
        Pools
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 shadow-xl">
          {filteredPools.length === 0 ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full text-left px-3 py-2 text-sm text-slate-500"
            >
              No pool found. You can type manually.
            </button>
          ) : (
            filteredPools.map((pool) => (
              <button
                key={pool[".id"] || pool.name}
                type="button"
                onClick={() => {
                  onChange(pool.name);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-slate-800"
              >
                <div className="text-sm text-slate-100">{pool.name}</div>
                <div className="text-xs text-slate-500">
                  {pool.ranges || pool["address-ranges"] || "—"}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function SecretModal({ secret, profiles, onClose, onSave }) {
  const [form, setForm] = useState(
    secret || {
      name: "",
      password: "",
      profile: "default",
      service: "ppp",
      disabled: false,
    },
  );

  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name) return toast.error("Username required");
    if (!form.password) return toast.error("Password required");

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
          <h2 className="font-semibold">
            {secret ? "Edit Secret" : "Add PPP Secret"}
          </h2>
          <button onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div>
              <label className="form-label">Username *</label>
              <input
                className="input"
                value={form.name || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                required
              />
            </div>

            <div>
              <label className="form-label">Password *</label>
              <div className="relative">
                <input
                  className="input pr-10"
                  type={showPwd ? "text" : "password"}
                  value={form.password || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, password: e.target.value }))
                  }
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                >
                  {showPwd ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Profile</label>
                <select
                  className="select"
                  value={form.profile || "default"}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, profile: e.target.value }))
                  }
                >
                  {profiles.map((p) => (
                    <option key={p[".id"] || p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label">Service</label>
                <select
                  className="select"
                  value={form.service || "ppp"}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, service: e.target.value }))
                  }
                >
                  {["ppp", "pppoe", "l2tp", "pptp", "ovpn", "sstp"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={form.disabled === true || form.disabled === "true"}
                onChange={(e) =>
                  setForm((f) => ({ ...f, disabled: e.target.checked }))
                }
              />
              Disabled
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function splitDns(profile) {
  const dns = String(profile?.["dns-server"] || "");
  const parts = dns
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  return {
    primaryDns: profile?.primaryDns || parts[0] || "",
    secondaryDns: profile?.secondaryDns || parts[1] || "",
  };
}

function ProfileModal({ profile, pools, onClose, onSave }) {
  const dns = splitDns(profile);

  const [form, setForm] = useState({
    ...(profile || {}),
    name: profile?.name || "",
    "rate-limit": profile?.["rate-limit"] || "",
    "local-address": profile?.["local-address"] || "",
    "remote-address": profile?.["remote-address"] || "",
    primaryDns: dns.primaryDns,
    secondaryDns: dns.secondaryDns,
  });

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name) return toast.error("Profile name required");

    const payload = {
      ...form,
      "dns-server": [form.primaryDns, form.secondaryDns]
        .filter(Boolean)
        .join(","),
    };

    delete payload.primaryDns;
    delete payload.secondaryDns;

    setSaving(true);
    try {
      await onSave(payload);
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
      <div className="modal max-w-2xl">
        <div className="modal-header">
          <h2 className="font-semibold">
            {profile ? "Edit Profile" : "Add Profile"}
          </h2>
          <button onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div>
              <label className="form-label">Profile Name *</label>
              <input
                className="input"
                value={form.name || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                required
              />
            </div>

            <div>
              <label className="form-label">Rate Limit</label>
              <input
                className="input"
                placeholder="10M/10M"
                value={form["rate-limit"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "rate-limit": e.target.value }))
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <PoolInput
                label="Local Address"
                value={form["local-address"]}
                pools={pools}
                onChange={(value) =>
                  setForm((f) => ({ ...f, "local-address": value }))
                }
                placeholder="Type IP or select pool"
              />

              <PoolInput
                label="Remote Address / Pool"
                value={form["remote-address"]}
                pools={pools}
                onChange={(value) =>
                  setForm((f) => ({ ...f, "remote-address": value }))
                }
                placeholder="Type IP/pool or select pool"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Primary DNS</label>
                <input
                  className="input"
                  placeholder="8.8.8.8"
                  value={form.primaryDns || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, primaryDns: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">Secondary DNS</label>
                <input
                  className="input"
                  placeholder="1.1.1.1"
                  value={form.secondaryDns || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, secondaryDns: e.target.value }))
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
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PPPServerModal({ server, profiles, interfaces, onClose, onSave }) {
  const getAuthArray = (value) => {
    if (!value) return ["mschap2", "mschap1"];
    return String(value)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  };

  const [authMethods, setAuthMethods] = useState(
    getAuthArray(server?.authentication),
  );

  const [form, setForm] = useState({
    ...(server || {}),
    type: server?.type || "pppoe",
    enabled: server?.enabled === "true",
    disabled: server?.disabled === "true",
    serviceName: server?.["service-name"] || server?.serviceName || "",
    interface: server?.interface || "",
    "default-profile": server?.["default-profile"] || "default",
    authentication: server?.authentication || "mschap2,mschap1",
    "max-mtu": server?.["max-mtu"] || "1480",
    "max-mru": server?.["max-mru"] || "1480",
    "keepalive-timeout": server?.["keepalive-timeout"] || "10",
    "one-session-per-host": server?.["one-session-per-host"] || "no",
    "use-ipsec": server?.["use-ipsec"] || "no",
    "ipsec-secret": server?.["ipsec-secret"] || "",
  });

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.type) return toast.error("Server type required");
    if (!form["default-profile"])
      return toast.error("Default profile required");

    if (form.type === "pppoe") {
      if (!form.serviceName) return toast.error("PPPoE service name required");
      if (!form.interface) return toast.error("PPPoE interface required");
    }

    setSaving(true);

    try {
      await onSave({
        ...form,
        authentication: authMethods.join(","),
      });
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
      <div className="modal max-w-2xl">
        <div className="modal-header">
          <h2 className="font-semibold">
            {form.type === "pppoe"
              ? server?.[".id"]
                ? "Edit PPPoE Server"
                : "Add PPPoE Server"
              : "PPP Server Settings"}
          </h2>
          <button onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Server Type *</label>
                <select
                  className="select"
                  value={form.type}
                  disabled={Boolean(server)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, type: e.target.value }))
                  }
                >
                  <option value="pppoe">PPPoE</option>
                  <option value="pptp">PPTP</option>
                  <option value="l2tp">L2TP</option>
                </select>
              </div>

              <div>
                <label className="form-label">Default Profile *</label>
                <select
                  className="select"
                  value={form["default-profile"]}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      "default-profile": e.target.value,
                    }))
                  }
                  required
                >
                  {profiles.map((p) => (
                    <option key={p[".id"] || p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {form.type === "pppoe" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Service Name *</label>
                  <input
                    className="input"
                    placeholder="pppoe-server"
                    value={form.serviceName || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, serviceName: e.target.value }))
                    }
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Interface *</label>
                  <select
                    className="select"
                    value={form.interface || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, interface: e.target.value }))
                    }
                    required
                  >
                    <option value="">Select interface</option>
                    {interfaces.map((i) => (
                      <option key={i[".id"] || i.name} value={i.name}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={
                  form.type === "pppoe"
                    ? form.disabled !== true && form.disabled !== "true"
                    : form.enabled
                }
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm((f) =>
                    form.type === "pppoe"
                      ? { ...f, disabled: !checked }
                      : { ...f, enabled: checked },
                  );
                }}
              />
              Enable server
            </label>

            <div>
              <label className="form-label">Authentication Methods</label>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-700 bg-slate-900/50 p-3">
                {["pap", "chap", "mschap1", "mschap2"].map((method) => (
                  <label
                    key={method}
                    className="flex items-center gap-2 text-sm text-slate-300 rounded-lg px-2 py-2 hover:bg-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={authMethods.includes(method)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...authMethods, method]
                          : authMethods.filter((x) => x !== method);

                        setAuthMethods(next);
                        setForm((f) => ({
                          ...f,
                          authentication: next.join(","),
                        }));
                      }}
                    />
                    <span>{method.toUpperCase()}</span>
                  </label>
                ))}
              </div>
            </div>

            <div
              className={
                form.type === "pppoe"
                  ? "grid grid-cols-4 gap-3"
                  : "grid grid-cols-3 gap-3"
              }
            >
              <div>
                <label className="form-label">Max MTU</label>
                <input
                  className="input"
                  value={form["max-mtu"] || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, "max-mtu": e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">Max MRU</label>
                <input
                  className="input"
                  value={form["max-mru"] || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, "max-mru": e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">Keepalive</label>
                <input
                  className="input"
                  value={form["keepalive-timeout"] || ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      "keepalive-timeout": e.target.value,
                    }))
                  }
                />
              </div>

              {form.type === "pppoe" && (
                <div>
                  <label className="form-label">One Session Per Host</label>
                  <select
                    className="select"
                    value={form["one-session-per-host"] || "no"}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        "one-session-per-host": e.target.value,
                      }))
                    }
                  >
                    <option value="no">no</option>
                    <option value="yes">yes</option>
                  </select>
                </div>
              )}
            </div>

            {form.type === "l2tp" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Use IPsec</label>
                  <select
                    className="select"
                    value={form["use-ipsec"] || "no"}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, "use-ipsec": e.target.value }))
                    }
                  >
                    <option value="no">no</option>
                    <option value="yes">yes</option>
                    <option value="required">required</option>
                  </select>
                </div>

                <div>
                  <label className="form-label">IPsec Secret</label>
                  <input
                    className="input"
                    type="password"
                    value={form["ipsec-secret"] || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, "ipsec-secret": e.target.value }))
                    }
                  />
                </div>
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ActiveUserModal({ user, routerId, onClose, onDisconnect }) {
  const [traffic, setTraffic] = useState({
    uploadSpeed: "0kbps",
    downloadSpeed: "0kbps",
  });

  const [ping, setPing] = useState([]);
  const [pinging, setPinging] = useState(false);

  const fetchTraffic = useCallback(async () => {
    try {
      const res = await api.post(
        `/routers/${routerId}/ppp/active/traffic`,
        user,
      );
      setTraffic(res.data);
    } catch {
      setTraffic({
        uploadSpeed: "0kbps",
        downloadSpeed: "0kbps",
      });
    }
  }, [routerId, user]);

  useEffect(() => {
    fetchTraffic();

    const interval = setInterval(() => {
      fetchTraffic();
    }, 3000);

    return () => clearInterval(interval);
  }, [fetchTraffic]);

  const pingUser = async () => {
    if (!user.address) return toast.error("User IP not found");

    setPinging(true);
    try {
      const res = await api.post(`/routers/${routerId}/tools/ping`, {
        address: user.address,
        count: 4,
      });
      setPing(res.data || []);
    } catch (err) {
      toast.error(err.response?.data?.error || "Ping failed");
    } finally {
      setPinging(false);
    }
  };

  const totalPing = ping.length;
  const lostPing = ping.filter(
    (row) =>
      row.status === "timeout" ||
      row.status === "failed" ||
      row.status === "no-response",
  ).length;
  const loss = totalPing ? Math.round((lostPing / totalPing) * 100) : 0;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal max-w-2xl">
        <div className="modal-header">
          <h2 className="font-semibold">PPP User Details</h2>
          <button onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <div className="modal-body space-y-5 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">PPP Name</label>
              <div className="font-mono text-slate-100">{user.name || "—"}</div>
            </div>

            <div>
              <label className="form-label">IP Address</label>
              <div className="font-mono text-slate-100">
                {user.address || "—"}
              </div>
            </div>

            <div>
              <label className="form-label">MAC Address</label>
              <div className="font-mono text-slate-100">
                {user["caller-id"] || "—"}
              </div>
            </div>

            <div>
              <label className="form-label">Uptime</label>
              <div className="font-mono text-slate-100">
                {user.uptime || "—"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <div className="flex items-center gap-2 text-blue-400 mb-2">
                <Activity className="w-4 h-4" />
                <span className="text-sm font-medium">Upload</span>
              </div>
              <div className="text-2xl font-mono text-blue-400">
                {traffic.uploadSpeed || "0kbps"}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <div className="flex items-center gap-2 text-green-400 mb-2">
                <Activity className="w-4 h-4" />
                <span className="text-sm font-medium">Download</span>
              </div>
              <div className="text-2xl font-mono text-green-400">
                {traffic.downloadSpeed || "0kbps"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={pingUser}
              disabled={pinging}
              className="btn-secondary"
            >
              <Wifi className="w-4 h-4" />
              {pinging ? "Pinging..." : "Ping User"}
            </button>

            {ping.length > 0 && (
              <div className="text-sm text-slate-300 flex gap-3 flex-wrap items-center">
                {ping.map((row, index) => {
                  const isTimeout =
                    row.status === "timeout" ||
                    row.status === "failed" ||
                    row.status === "no-response";

                  const time = row.time || row["time"] || "—";

                  return (
                    <span
                      key={index}
                      className={isTimeout ? "text-red-400" : "text-green-400"}
                    >
                      {isTimeout ? "Timeout" : time}
                    </span>
                  );
                })}

                <span
                  className={`flex items-center gap-1 ${loss > 0 ? "text-red-400" : "text-green-400"} font-medium`}
                >
                  <Gauge className="w-3.5 h-3.5" />
                  {loss}% loss
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button onClick={onClose} className="btn-secondary">
            Close
          </button>
          <button
            onClick={() => onDisconnect(user)}
            disabled={!user[".id"]}
            className="btn-danger"
          >
            <UserX className="w-4 h-4" />
            Disconnect
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PPPPage() {
  const { routerId } = useParams();

  const cachedPPP = (() => {
    try {
      const saved = sessionStorage.getItem(`ppp:${routerId}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  })();

  const hasCachedPPP =
    (cachedPPP.active?.length || 0) > 0 ||
    (cachedPPP.secrets?.length || 0) > 0 ||
    (cachedPPP.profiles?.length || 0) > 0 ||
    (cachedPPP.servers?.length || 0) > 0;

  const [tab, setTab] = useState("active");
  const [active, setActive] = useState(cachedPPP.active || []);
  const [secrets, setSecrets] = useState(cachedPPP.secrets || []);
  const [profiles, setProfiles] = useState(cachedPPP.profiles || []);
  const [pools, setPools] = useState(cachedPPP.pools || []);
  const [servers, setServers] = useState(cachedPPP.servers || []);
  const [interfaces, setInterfaces] = useState(cachedPPP.interfaces || []);

  const [loading, setLoading] = useState(!hasCachedPPP);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);
  const [viewUser, setViewUser] = useState(null);
  const [showPasswords, setShowPasswords] = useState({});
  const [showAllPasswords, setShowAllPasswords] = useState(false);

  const savePPPToCache = useCallback(
    (nextData) => {
      sessionStorage.setItem(`ppp:${routerId}`, JSON.stringify(nextData));
    },
    [routerId],
  );

  const fetchAll = useCallback(
    async (showLoader = true) => {
      const hasOldData = (() => {
        try {
          const saved = sessionStorage.getItem(`ppp:${routerId}`);
          if (!saved) return false;

          const data = JSON.parse(saved);
          return (
            (data.active?.length || 0) > 0 ||
            (data.secrets?.length || 0) > 0 ||
            (data.profiles?.length || 0) > 0 ||
            (data.servers?.length || 0) > 0
          );
        } catch {
          return false;
        }
      })();

      if (showLoader) {
        if (hasOldData) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
      }

      try {
        const a = await api.get(`/routers/${routerId}/ppp/active`);
        setActive(a.data || []);

        const [s, p, poolRes, serverRes, ifaceRes] = await Promise.all([
          api.get(`/routers/${routerId}/ppp/secrets`),
          api.get(`/routers/${routerId}/ppp/profiles`),
          api.get(`/routers/${routerId}/pools`),
          api.get(`/routers/${routerId}/ppp/servers`),
          api.get(`/routers/${routerId}/interfaces`),
        ]);

        const nextData = {
          active: a.data || [],
          secrets: s.data || [],
          profiles: p.data || [],
          pools: poolRes.data || [],
          servers: serverRes.data || [],
          interfaces: ifaceRes.data || [],
        };

        setActive(nextData.active);
        setSecrets(nextData.secrets);
        setProfiles(nextData.profiles);
        setPools(nextData.pools);
        setServers(nextData.servers);
        setInterfaces(nextData.interfaces);

        savePPPToCache(nextData);
      } catch (err) {
        if (showLoader) {
          toast.error(err.response?.data?.error || "Failed to load PPP data");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [routerId, savePPPToCache],
  );

  const fetchActiveOnly = useCallback(async () => {
    try {
      const res = await api.get(`/routers/${routerId}/ppp/active`);
      const nextActive = res.data || [];
      setActive(nextActive);

      try {
        const saved = sessionStorage.getItem(`ppp:${routerId}`);
        const oldData = saved ? JSON.parse(saved) : {};
        sessionStorage.setItem(
          `ppp:${routerId}`,
          JSON.stringify({
            ...oldData,
            active: nextActive,
          }),
        );
      } catch {
        // ignore cache error
      }
    } catch {
      // silent refresh fail
    }
  }, [routerId]);

  useEffect(() => {
    fetchAll();

    const interval = setInterval(() => {
      if (!viewUser) fetchActiveOnly();
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchAll, fetchActiveOnly, viewUser]);

  const askConfirm = ({
    title,
    message,
    confirmText,
    danger = true,
    action,
  }) => {
    setConfirmModal({
      title,
      message,
      confirmText,
      danger,
      onConfirm: async () => {
        setConfirmModal(null);
        await action();
      },
    });
  };

  const disconnectUser = async (user) => {
    askConfirm({
      title: "Disconnect PPP User",
      message: `Are you sure you want to disconnect "${user.name || "this user"}"?`,
      confirmText: "Disconnect",
      danger: true,
      action: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/ppp/active/${encodeURIComponent(user[".id"])}`,
          );
          toast.success("User disconnected");
          setViewUser(null);
          fetchAll(false);
        } catch (err) {
          toast.error(err.response?.data?.error || "Failed to disconnect");
        }
      },
    });
  };

  const toggleSecret = async (secret) => {
    const isDisabled = secret.disabled === "true";
    const nextAction = isDisabled ? "Enable" : "Disable";

    askConfirm({
      title: `${nextAction} PPP Secret`,
      message: `Are you sure you want to ${nextAction.toLowerCase()} secret "${secret.name || ""}"?`,
      confirmText: nextAction,
      danger: !isDisabled,
      action: async () => {
        try {
          await api.put(
            `/routers/${routerId}/ppp/secrets/${encodeURIComponent(secret[".id"])}`,
            {
              disabled: isDisabled ? "no" : "yes",
            },
          );

          toast.success(`Secret ${isDisabled ? "enabled" : "disabled"}`);
          fetchAll(false);
        } catch (err) {
          toast.error(err.response?.data?.error || `${nextAction} failed`);
        }
      },
    });
  };

  const deleteSecret = async (secret) => {
    askConfirm({
      title: "Delete PPP Secret",
      message: `Are you sure you want to delete secret "${secret.name || ""}"?`,
      confirmText: "Delete",
      danger: true,
      action: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/ppp/secrets/${encodeURIComponent(secret[".id"])}`,
          );
          toast.success("Secret deleted");
          fetchAll(false);
        } catch (err) {
          toast.error(err.response?.data?.error || "Delete failed");
        }
      },
    });
  };

  const deleteProfile = async (profile) => {
    askConfirm({
      title: "Delete PPP Profile",
      message: `Are you sure you want to delete profile "${profile.name || ""}"?`,
      confirmText: "Delete",
      danger: true,
      action: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/ppp/profiles/${encodeURIComponent(profile[".id"])}`,
          );
          toast.success("Profile deleted");
          fetchAll(false);
        } catch (err) {
          toast.error(err.response?.data?.error || "Delete failed");
        }
      },
    });
  };

  const deleteServer = async (server) => {
    askConfirm({
      title: "Delete PPPoE Server",
      message: `Are you sure you want to delete PPPoE server "${server["service-name"] || server.serviceName || server.interface || ""}"?`,
      confirmText: "Delete",
      danger: true,
      action: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/ppp/servers/pppoe/${encodeURIComponent(server[".id"])}`,
          );
          toast.success("PPPoE server deleted");
          fetchAll(false);
        } catch (err) {
          toast.error(err.response?.data?.error || "Delete failed");
        }
      },
    });
  };

  const saveSecret = async (form) => {
    try {
      const payload = {
        ...form,
        disabled: form.disabled === true ? "yes" : "no",
      };

      if (form[".id"]) {
        await api.put(
          `/routers/${routerId}/ppp/secrets/${encodeURIComponent(form[".id"])}`,
          payload,
        );
        toast.success("Secret updated");
      } else {
        await api.post(`/routers/${routerId}/ppp/secrets`, payload);
        toast.success("Secret created");
      }

      fetchAll(false);
    } catch (err) {
      toast.error(err.response?.data?.error || "Save failed");
      throw err;
    }
  };

  const saveProfile = async (form) => {
    try {
      const payload = Object.fromEntries(
        Object.entries(form).filter(
          ([, value]) => value !== undefined && value !== null,
        ),
      );

      if (form[".id"]) {
        await api.put(
          `/routers/${routerId}/ppp/profiles/${encodeURIComponent(form[".id"])}`,
          payload,
        );
        toast.success("Profile updated");
      } else {
        await api.post(`/routers/${routerId}/ppp/profiles`, payload);
        toast.success("Profile created");
      }

      fetchAll(false);
    } catch (err) {
      toast.error(err.response?.data?.error || "Save failed");
      throw err;
    }
  };

  const saveServer = async (form) => {
    try {
      if (form.type === "pppoe") {
        const payload = {
          ...form,
          "service-name": form.serviceName,
          disabled:
            form.disabled === true || form.disabled === "true" ? "yes" : "no",
        };

        delete payload.serviceName;

        if (form[".id"]) {
          await api.put(
            `/routers/${routerId}/ppp/servers/pppoe/${encodeURIComponent(form[".id"])}`,
            payload,
          );
          toast.success("PPPoE server updated");
        } else {
          await api.post(`/routers/${routerId}/ppp/servers/pppoe`, payload);
          toast.success("PPPoE server added");
        }
      } else {
        await api.put(`/routers/${routerId}/ppp/servers/${form.type}`, form);
        toast.success(`${form.type.toUpperCase()} server updated`);
      }

      fetchAll(false);
    } catch (err) {
      toast.error(err.response?.data?.error || "Server save failed");
      throw err;
    }
  };

  const toggleServer = async (server) => {
    const isPppoe = server.type === "pppoe";
    const currentlyEnabled = isPppoe
      ? server.disabled !== "true"
      : server.enabled === "true";
    const nextAction = currentlyEnabled ? "Disable" : "Enable";

    askConfirm({
      title: `${nextAction} ${server.type.toUpperCase()} Server`,
      message: `Are you sure you want to ${nextAction.toLowerCase()} this ${server.type.toUpperCase()} server?`,
      confirmText: nextAction,
      danger: currentlyEnabled,
      action: async () => {
        try {
          if (isPppoe) {
            const nextDisabled = currentlyEnabled ? "yes" : "no";

            await api.put(
              `/routers/${routerId}/ppp/servers/pppoe/${encodeURIComponent(server[".id"])}`,
              {
                ...server,
                disabled: nextDisabled,
              },
            );

            toast.success(
              nextDisabled === "yes"
                ? "PPPoE server disabled"
                : "PPPoE server enabled",
            );
          } else {
            const nextEnabled = !currentlyEnabled;

            await api.put(`/routers/${routerId}/ppp/servers/${server.type}`, {
              ...server,
              enabled: nextEnabled,
            });

            toast.success(
              nextEnabled
                ? `${server.type.toUpperCase()} enabled`
                : `${server.type.toUpperCase()} disabled`,
            );
          }

          fetchAll(false);
        } catch (err) {
          toast.error(err.response?.data?.error || "Toggle failed");
        }
      },
    });
  };

  const filteredActive = active.filter(
    (u) =>
      !search ||
      u.name?.toLowerCase().includes(search.toLowerCase()) ||
      u.address?.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredSecrets = secrets.filter(
    (s) =>
      !search ||
      s.name?.toLowerCase().includes(search.toLowerCase()) ||
      s.profile?.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredProfiles = profiles.filter(
    (p) => !search || p.name?.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredServers = servers.filter(
    (s) =>
      !search ||
      s.type?.toLowerCase().includes(search.toLowerCase()) ||
      s.interface?.toLowerCase().includes(search.toLowerCase()) ||
      s["service-name"]?.toLowerCase().includes(search.toLowerCase()),
  );

  const getTabCount = (t) => {
    if (t === "active") return active.length;
    if (t === "secrets") return secrets.length;
    if (t === "profiles") return profiles.length;
    if (t === "servers") return servers.length;
    return 0;
  };

  return (
    <div className="animate-fade-in">
      <div className="flex gap-1 p-1 bg-slate-800/50 rounded-lg w-fit mb-6">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-all ${
              tab === t
                ? "bg-blue-600 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {t} ({getTabCount(t)})
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 mb-4">
        <input
          className="input max-w-sm"
          placeholder={`Search ${tab}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          type="button"
          onClick={fetchAll}
          className="btn-icon"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>

        {refreshing && (
          <div className="flex items-center gap-2 text-xs text-cyan-400">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
            </span>
            Refreshing PPP data...
          </div>
        )}

        {tab === "secrets" && (
          <button
            type="button"
            onClick={() => setShowAllPasswords((v) => !v)}
            className="btn-secondary"
          >
            {showAllPasswords ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
            {showAllPasswords ? "Hide All Passwords" : "Show All Passwords"}
          </button>
        )}

        {tab === "secrets" && (
          <button
            onClick={() => setModal({ type: "secrets" })}
            className="btn-primary ml-auto"
          >
            <Plus className="w-4 h-4" />
            Add Secret
          </button>
        )}

        {tab === "profiles" && (
          <button
            onClick={() => setModal({ type: "profiles" })}
            className="btn-primary ml-auto"
          >
            <Plus className="w-4 h-4" />
            Add Profile
          </button>
        )}

        {tab === "servers" && (
          <button
            onClick={() =>
              setModal({ type: "servers", data: { type: "pppoe" } })
            }
            className="btn-primary ml-auto"
          >
            <Plus className="w-4 h-4" />
            Add PPPoE Server
          </button>
        )}
      </div>

      {tab === "active" && (
        <div className="table-container">
          <table className="data-table table-fixed w-full">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[16%]" />
              <col className="w-[17%]" />
              <col className="w-[12%]" />
              <col className="w-[18%]" />
              <col className="w-[15%]" />
            </colgroup>

            <thead>
              <tr>
                <th>Username</th>
                <th>IP Address</th>
                <th>Uptime</th>
                <th>Service</th>
                <th>Caller ID</th>
                <th>
                  <th className="text-center">Actions</th>
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <PPPTableLoader colSpan={6} />
              ) : filteredActive.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500">
                    No active connections
                  </td>
                </tr>
              ) : (
                filteredActive.map((u) => (
                  <tr key={u[".id"] || u.name}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="status-dot online" />
                        {u.name}
                      </div>
                    </td>

                    <td className="font-mono text-xs">{u.address || "—"}</td>
                    <td className="text-slate-400">{u.uptime || "—"}</td>

                    <td>
                      <span className="badge-blue">{u.service || "ppp"}</span>
                    </td>

                    <td className="text-slate-500 text-xs">
                      {u["caller-id"] || "—"}
                    </td>

                    <td className="text-center">
                      <div className="flex gap-1 justify-center">
                        <button
                          onClick={() => setViewUser(u)}
                          className="btn-icon text-blue-400 hover:text-blue-300"
                          title="View"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => disconnectUser(u)}
                          disabled={!u[".id"]}
                          className="btn-icon text-red-400 hover:text-red-300"
                          title="Disconnect"
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "secrets" && (
        <div className="table-container">
          <table className="data-table table-fixed w-full">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[16%]" />
              <col className="w-[17%]" />
              <col className="w-[12%]" />
              <col className="w-[18%]" />
              <col className="w-[15%]" />
            </colgroup>

            <thead>
              <tr>
                <th>Username</th>
                <th>Password</th>
                <th>Profile</th>
                <th>Service</th>
                <th>Status</th>
                <th>
                  <th className="text-center">Actions</th>
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <PPPTableLoader colSpan={6} />
              ) : filteredSecrets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500">
                    No secrets found
                  </td>
                </tr>
              ) : (
                filteredSecrets.map((s) => (
                  <tr key={s[".id"]}>
                    <td className="font-medium">{s.name}</td>

                    <td className="font-mono text-xs">
                      <div className="flex items-center gap-2">
                        {showAllPasswords || showPasswords[s[".id"]]
                          ? s.password
                          : "••••••••"}

                        <button
                          onClick={() =>
                            setShowPasswords((p) => ({
                              ...p,
                              [s[".id"]]: !p[s[".id"]],
                            }))
                          }
                          className="text-slate-600 hover:text-slate-400"
                        >
                          {showPasswords[s[".id"]] ? (
                            <EyeOff className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td>
                      <span className="badge-blue">
                        {s.profile || "default"}
                      </span>
                    </td>

                    <td className="text-slate-400">{s.service || "ppp"}</td>

                    <td>
                      <span
                        className={
                          s.disabled === "true" ? "badge-red" : "badge-green"
                        }
                      >
                        {s.disabled === "true" ? "Disabled" : "Active"}
                      </span>
                    </td>

                    <td className="text-center">
                      <div className="flex gap-1 justify-center">
                        <button
                          onClick={() => toggleSecret(s)}
                          className={
                            s.disabled === "true"
                              ? "btn-icon text-green-400"
                              : "btn-icon text-red-400"
                          }
                          title={
                            s.disabled === "true"
                              ? "Enable Secret"
                              : "Disable Secret"
                          }
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => setModal({ type: "secrets", data: s })}
                          className="btn-icon"
                          title="Edit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => deleteSecret(s)}
                          className="btn-icon text-red-400"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "profiles" && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Local Address</th>
                <th>Remote Address / Pool</th>
                <th>Primary DNS</th>
                <th>Secondary DNS</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <PPPTableLoader colSpan={6} />
              ) : filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500">
                    No profiles
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((p) => {
                  const dns = splitDns(p);

                  return (
                    <tr key={p[".id"] || p.name}>
                      <td className="font-medium text-slate-100">{p.name}</td>
                      <td className="font-mono text-xs text-slate-400">
                        {p["local-address"] || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {p["remote-address"] || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {dns.primaryDns || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {dns.secondaryDns || "—"}
                      </td>

                      <td>
                        <div className="flex gap-1">
                          <button
                            onClick={() =>
                              setModal({ type: "profiles", data: p })
                            }
                            className="btn-icon"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => deleteProfile(p)}
                            className="btn-icon text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {tab === "servers" && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Server</th>
                <th>Service / Interface</th>
                <th>Status</th>
                <th>Authentication</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <PPPTableLoader colSpan={5} />
              ) : filteredServers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-slate-500">
                    No server data
                  </td>
                </tr>
              ) : (
                filteredServers.map((server) => {
                  const isPppoe = server.type === "pppoe";
                  const enabled = isPppoe
                    ? server.disabled !== "true"
                    : server.enabled === "true";

                  return (
                    <tr
                      key={`${server.type}-${server[".id"] || server.interface || server.type}`}
                    >
                      <td>
                        <div className="flex items-center gap-2">
                          <Server className="w-4 h-4 text-blue-400" />
                          <span className="font-medium uppercase">
                            {server.type}
                          </span>
                        </div>
                      </td>

                      <td className="text-slate-400">
                        {isPppoe ? (
                          <div>
                            <div className="font-mono text-xs text-slate-200">
                              {server["service-name"] || "—"}
                            </div>
                            <div className="font-mono text-xs text-slate-500">
                              {server.interface || "—"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500">Global server</span>
                        )}
                      </td>

                      <td>
                        <span className={enabled ? "badge-green" : "badge-red"}>
                          {enabled ? "Enabled" : "Disabled"}
                        </span>
                      </td>

                      <td className="text-slate-400">
                        {server.authentication || "—"}
                      </td>

                      <td>
                        <div className="flex gap-1">
                          <button
                            onClick={() => toggleServer(server)}
                            className={
                              enabled
                                ? "btn-icon text-red-400"
                                : "btn-icon text-green-400"
                            }
                            title={enabled ? "Disable" : "Enable"}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() =>
                              setModal({ type: "servers", data: server })
                            }
                            className="btn-icon"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>

                          {isPppoe && (
                            <button
                              onClick={() => deleteServer(server)}
                              className="btn-icon text-red-400"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {modal?.type === "secrets" && (
        <SecretModal
          secret={modal.data}
          profiles={profiles}
          onClose={() => setModal(null)}
          onSave={saveSecret}
        />
      )}

      {modal?.type === "profiles" && (
        <ProfileModal
          profile={modal.data}
          pools={pools}
          onClose={() => setModal(null)}
          onSave={saveProfile}
        />
      )}

      {modal?.type === "servers" && (
        <PPPServerModal
          server={modal.data}
          profiles={profiles}
          interfaces={interfaces}
          onClose={() => setModal(null)}
          onSave={saveServer}
        />
      )}

      {viewUser && (
        <ActiveUserModal
          user={viewUser}
          routerId={routerId}
          onClose={() => setViewUser(null)}
          onDisconnect={disconnectUser}
        />
      )}

      {confirmModal && (
        <ConfirmModal
          title={confirmModal.title}
          message={confirmModal.message}
          confirmText={confirmModal.confirmText}
          danger={confirmModal.danger}
          onCancel={() => setConfirmModal(null)}
          onConfirm={confirmModal.onConfirm}
        />
      )}
    </div>
  );
}
