import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  RefreshCw,
  Power,
  Plus,
  Trash2,
  Edit,
  Eye,
  Activity,
  Network,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";

function isPPPInterface(iface) {
  const type = String(iface?.type || "").toLowerCase();
  const name = String(iface?.name || "").toLowerCase();

  return (
    type === "pppoe-in" ||
    type === "ppp" ||
    name.startsWith("<pppoe-") ||
    name.startsWith("<pptp-") ||
    name.startsWith("<l2tp-") ||
    name.startsWith("<sststp-") ||
    name.startsWith("<sstp-") ||
    name.startsWith("<ovpn-")
  );
}

function getInterfaceGroup(iface) {
  const type = String(iface?.type || "").toLowerCase();
  const name = String(iface?.name || "").toLowerCase();

  if (type === "vlan") return "vlan";
  if (type === "vxlan" || name.startsWith("vxlan")) return "vxlan";

  if (
    ["ether", "sfp", "sfp-sfpplus", "wlan"].includes(type) ||
    name.startsWith("ether") ||
    name.startsWith("sfp") ||
    name.startsWith("wlan")
  ) {
    return "physical";
  }

  return "other";
}

function TypeBadge({ type }) {
  const normalizedType = String(type || "").toLowerCase();

  if (normalizedType === "pppoe-in") {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap bg-orange-500/15 text-orange-400 border border-orange-500/30">
        pppoe
      </span>
    );
  }

  if (normalizedType === "vxlan") {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
        vxlan
      </span>
    );
  }

  const map = {
    ether: "badge-blue",
    vlan: "badge-purple",
    bridge: "badge-yellow",
    "sfp-sfpplus": "badge-green",
    wlan: "badge-amber",
    ppp: "badge-gray",
    "pppoe-client": "badge-gray",
    "pptp-out": "badge-yellow",
    loopback: "badge-green",
  };

  return (
    <span className={`${map[normalizedType] || "badge-gray"} whitespace-nowrap`}>
      {type || "unknown"}
    </span>
  );
}

function InterfaceFormModal({ iface, interfaces, onClose, onSave }) {
  const isEdit = Boolean(iface);

  const [form, setForm] = useState(
    iface
      ? {
          ...iface,
          type: iface.type || "vlan",
          name: iface.name || "",
          mtu: iface.mtu || iface["actual-mtu"] || "",
          comment: iface.comment || "",
          disabled: iface.disabled === "true",
          vni: iface.vni || "",
          port: iface.port || "4789",
          "local-address": iface["local-address"] || "",
          interface: iface.interface || "",
          arp: iface.arp || "",
        }
      : {
          type: "vlan",
          name: "",
          interface: "",
          "vlan-id": "",
          vni: "",
          port: "4789",
          "local-address": "",
          mtu: "",
          arp: "",
          comment: "",
          disabled: false,
        },
  );

  const [saving, setSaving] = useState(false);

  const physicalInterfaces = interfaces.filter((i) =>
    ["ether", "sfp", "sfp-sfpplus", "wlan", "bridge"].includes(
      String(i.type || "").toLowerCase(),
    ),
  );

  const handleClose = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name) return toast.error("Interface name required");

    if (!isEdit && form.type === "vlan") {
      if (!form.interface) return toast.error("Parent interface required");
      if (!form["vlan-id"]) return toast.error("VLAN ID required");
    }

    if (!isEdit && form.type === "vxlan") {
      if (!form.vni) return toast.error("VXLAN VNI required");
    }

    setSaving(true);

    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const isVlan = form.type === "vlan" || iface?.type === "vlan";
  const isVxlan = form.type === "vxlan" || iface?.type === "vxlan";

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && handleClose(e)}
    >
      <div className="modal max-w-2xl">
        <div className="modal-header">
          <h2 className="font-semibold">
            {isEdit ? "Edit Interface" : "Add Interface"}
          </h2>

          <button type="button" onClick={handleClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4 max-h-[70vh] overflow-y-auto">
            {!isEdit && (
              <div>
                <label className="form-label">Interface Type</label>
                <select
                  className="select"
                  value={form.type}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, type: e.target.value }))
                  }
                >
                  <option value="vlan">VLAN</option>
                  <option value="vxlan">VXLAN</option>
                  <option value="bridge">Bridge</option>
                </select>
              </div>
            )}

            <div>
              <label className="form-label">Name *</label>
              <input
                className="input"
                value={form.name || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder={
                  isVxlan ? "vxlan100" : isVlan ? "vlan100" : "Interface Name"
                }
                required
              />
            </div>

            {isVlan && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Parent Interface *</label>
                  <select
                    className="select"
                    value={form.interface || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, interface: e.target.value }))
                    }
                  >
                    <option value="">Select interface</option>
                    {physicalInterfaces.map((i) => (
                      <option key={i[".id"] || i.name} value={i.name}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">VLAN ID *</label>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="4094"
                    value={form["vlan-id"] || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, "vlan-id": e.target.value }))
                    }
                    placeholder="100"
                  />
                </div>
              </div>
            )}

            {isVxlan && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="form-label">VNI *</label>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      value={form.vni || ""}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, vni: e.target.value }))
                      }
                      placeholder="100"
                    />
                  </div>

                  <div>
                    <label className="form-label">UDP Port</label>
                    <input
                      className="input"
                      type="number"
                      value={form.port || "4789"}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, port: e.target.value }))
                      }
                      placeholder="4789"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
  <div>
    <label className="form-label">Local Address</label>
    <input
      className="input"
      value={form["local-address"] || ""}
      onChange={(e) =>
        setForm((f) => ({
          ...f,
          "local-address": e.target.value,
        }))
      }
      placeholder="Optional"
    />
  </div>

  <div>
    <label className="form-label">Interface</label>
    <select
      className="select"
      value={form.interface || ""}
      onChange={(e) =>
        setForm((f) => ({ ...f, interface: e.target.value }))
      }
    >
      <option value="">Any / none</option>
      {physicalInterfaces.map((i) => (
        <option key={i[".id"] || i.name} value={i.name}>
          {i.name}
        </option>
      ))}
    </select>
  </div>
</div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">MTU</label>
                <input
                  className="input"
                  value={form.mtu || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, mtu: e.target.value }))
                  }
                  placeholder={isVxlan ? "1450" : "1500"}
                />
              </div>

              <div>
                <label className="form-label">Comment</label>
                <input
                  className="input"
                  value={form.comment || ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, comment: e.target.value }))
                  }
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              onClick={handleClose}
              className="btn-secondary"
            >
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

function VtepFormModal({ vtep, vxlanInterfaces, onClose, onSave }) {
  const isEdit = Boolean(vtep);

  const [form, setForm] = useState(
    vtep
      ? {
          ...vtep,
          interface: vtep.interface || "",
          "remote-ip": vtep["remote-ip"] || "",
          comment: vtep.comment || "",
        }
      : {
          interface: "",
          "remote-ip": "",
          comment: "",
        },
  );

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.interface) return toast.error("VXLAN interface required");
    if (!form["remote-ip"]) return toast.error("Remote IP required");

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
      <div className="modal max-w-lg">
        <div className="modal-header">
          <h2 className="font-semibold">
            {isEdit ? "Edit VXLAN VTEP" : "Add VXLAN VTEP"}
          </h2>

          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div>
              <label className="form-label">VXLAN Interface *</label>
              <select
                className="select"
                value={form.interface || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, interface: e.target.value }))
                }
              >
                <option value="">Select VXLAN</option>
                {vxlanInterfaces.map((i) => (
                  <option key={i[".id"] || i.name} value={i.name}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label">Remote IP *</label>
              <input
                className="input"
                value={form["remote-ip"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "remote-ip": e.target.value }))
                }
                placeholder="10.10.10.2"
              />
            </div>

            <div>
              <label className="form-label">Comment</label>
              <input
                className="input"
                value={form.comment || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, comment: e.target.value }))
                }
                placeholder="Optional"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save VTEP"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function VtepManagerModal({
  vteps,
  vxlanInterfaces,
  onClose,
  onAdd,
  onEdit,
  onDelete,
}) {
  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal max-w-3xl">
        <div className="modal-header">
          <h2 className="font-semibold flex items-center gap-2">
            <Network className="w-4 h-4 text-cyan-400" />
            VXLAN VTEPs
          </h2>

          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <div className="modal-body">
          <div className="flex justify-end mb-4">
            <button type="button" onClick={onAdd} className="btn-primary">
              <Plus className="w-4 h-4" />
              Add VTEP
            </button>
          </div>

          {vxlanInterfaces.length === 0 ? (
            <div className="text-center text-slate-500 py-10">
              Create a VXLAN interface first.
            </div>
          ) : vteps.length === 0 ? (
            <div className="text-center text-slate-500 py-10">
              No VXLAN VTEPs found.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 overflow-hidden">
              <div className="grid grid-cols-[30%_30%_25%_15%] bg-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <div className="px-4 py-3">Interface</div>
                <div className="px-4 py-3">Remote IP</div>
                <div className="px-4 py-3">Comment</div>
                <div className="px-4 py-3 text-right">Actions</div>
              </div>

              {vteps.map((vtep) => (
                <div
                  key={vtep[".id"] || `${vtep.interface}-${vtep["remote-ip"]}`}
                  className="grid grid-cols-[30%_30%_25%_15%] items-center border-t border-slate-800"
                >
                  <div className="px-4 py-3 font-mono text-sm text-slate-200">
                    {vtep.interface || "—"}
                  </div>

                  <div className="px-4 py-3 font-mono text-sm text-slate-300">
                    {vtep["remote-ip"] || "—"}
                  </div>

                  <div className="px-4 py-3 text-sm text-slate-500 truncate">
                    {vtep.comment || "—"}
                  </div>

                  <div className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        className="btn-icon text-blue-400"
                        onClick={() => onEdit(vtep)}
                        title="Edit VTEP"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        className="btn-icon text-red-400"
                        onClick={() => onDelete(vtep)}
                        title="Remove VTEP"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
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

function InterfaceViewModal({
  iface,
  routerId,
  onClose,
  onEdit,
  onToggle,
  onDelete,
  onDisconnectPPP,
}) {
  const [traffic, setTraffic] = useState({
    uploadSpeed: "0kbps",
    downloadSpeed: "0kbps",
  });

  const fetchTraffic = useCallback(async () => {
    try {
      const res = await api.get(
        `/routers/${routerId}/interfaces/${encodeURIComponent(
          iface.name,
        )}/traffic`,
      );
      setTraffic(res.data);
    } catch (err) {
      setTraffic({
        uploadSpeed: "0kbps",
        downloadSpeed: "0kbps",
      });
    }
  }, [routerId, iface.name]);

  useEffect(() => {
    fetchTraffic();

    const interval = setInterval(() => {
      fetchTraffic();
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchTraffic]);

  const isVxlan = String(iface.type || "").toLowerCase() === "vxlan";

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal max-w-2xl">
        <div className="modal-header">
          <h2 className="font-semibold">Interface Details</h2>
          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <div className="modal-body space-y-5 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Name</label>
              <div className="font-mono text-slate-100">
                {iface.name || "—"}
              </div>
            </div>

            <div>
              <label className="form-label">Type</label>
              <TypeBadge type={iface.type} />
            </div>

            <div>
              <label className="form-label">Status</label>
              <div
                className={
                  iface.running === "true" ? "text-green-400" : "text-slate-400"
                }
              >
                {iface.running === "true" ? "Running" : "Not running"}
              </div>
            </div>

            <div>
              <label className="form-label">Disabled</label>
              <div
                className={
                  iface.disabled === "true" ? "text-red-400" : "text-green-400"
                }
              >
                {iface.disabled === "true" ? "Yes" : "No"}
              </div>
            </div>

            <div>
              <label className="form-label">MAC Address</label>
              <div className="font-mono text-slate-100">
                {iface["mac-address"] || "—"}
              </div>
            </div>

            <div>
              <label className="form-label">MTU</label>
              <div className="font-mono text-slate-100">
                {iface.mtu || iface["actual-mtu"] || "—"}
              </div>
            </div>

            <div>
              <label className="form-label">VLAN ID</label>
              <div className="font-mono text-slate-100">
                {iface["vlan-id"] ||
                  iface.vlanId ||
                  iface.vlan_id ||
                  iface.vlanid ||
                  "—"}
              </div>
            </div>

            <div>
              <label className="form-label">IP Address</label>
              <div className="font-mono text-slate-100">
                {iface.ipAddresses?.length
                  ? iface.ipAddresses.map((ip) => (
                      <div key={ip[".id"]}>{ip.address}</div>
                    ))
                  : "—"}
              </div>
            </div>

            {isVxlan && (
              <>
                <div>
                  <label className="form-label">VNI</label>
                  <div className="font-mono text-slate-100">
                    {iface.vni || "—"}
                  </div>
                </div>

                <div>
                  <label className="form-label">Port</label>
                  <div className="font-mono text-slate-100">
                    {iface.port || "4789"}
                  </div>
                </div>

                <div>
                  <label className="form-label">Local Address</label>
                  <div className="font-mono text-slate-100">
                    {iface["local-address"] || "—"}
                  </div>
                </div>

                <div>
                  <label className="form-label">Group Address</label>
                  <div className="font-mono text-slate-100">
                    {iface["group-address"] || "—"}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <div className="flex items-center gap-2 text-blue-400 mb-2">
                <Activity className="w-4 h-4" />
                <span className="text-sm font-medium">Upload / TX</span>
              </div>

              <div className="text-2xl font-mono text-blue-400">
                {traffic.uploadSpeed || "0kbps"}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <div className="flex items-center gap-2 text-green-400 mb-2">
                <Activity className="w-4 h-4" />
                <span className="text-sm font-medium">Download / RX</span>
              </div>

              <div className="text-2xl font-mono text-green-400">
                {traffic.downloadSpeed || "0kbps"}
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>

          {isPPPInterface(iface) ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDisconnectPPP(iface);
              }}
              className="btn-danger"
            >
              <Power className="w-4 h-4" />
              Disconnect PPP
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEdit(iface);
                }}
                className="btn-secondary"
              >
                <Edit className="w-4 h-4" />
                Edit
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggle(iface);
                }}
                className={
                  iface.disabled === "true" ? "btn-primary" : "btn-secondary"
                }
              >
                <Power className="w-4 h-4" />
                {iface.disabled === "true" ? "Enable" : "Disable"}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete(iface);
                }}
                className="btn-danger"
              >
                <Trash2 className="w-4 h-4" />
                Remove
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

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
          <button type="button" onClick={onCancel} className="btn-icon">
            ×
          </button>
        </div>

        <div className="modal-body">
          <p className="text-slate-300">{message}</p>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>

          <button
            type="button"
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

export default function InterfacesPage() {
  const { routerId } = useParams();

  const [interfaces, setInterfaces] = useState(() => {
    try {
      const saved = sessionStorage.getItem(`interfaces:${routerId}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [vteps, setVteps] = useState([]);
  const [loading, setLoading] = useState(interfaces.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modal, setModal] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const vxlanInterfaces = interfaces.filter(
    (i) =>
      String(i.type || "").toLowerCase() === "vxlan" ||
      String(i.name || "").toLowerCase().startsWith("vxlan"),
  );

  const fetchVteps = useCallback(async () => {
    try {
      const res = await api.get(`/routers/${routerId}/interfaces/vxlan/vteps`);
      setVteps(res.data || []);
    } catch {
      setVteps([]);
    }
  }, [routerId]);

  const fetchInterfaces = useCallback(
    async (showLoader = true) => {
      const hasOldData = interfaces.length > 0;

      if (showLoader) {
        if (hasOldData) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
      }

      try {
        const res = await api.get(`/routers/${routerId}/interfaces`);
        setInterfaces(res.data);

        sessionStorage.setItem(
          `interfaces:${routerId}`,
          JSON.stringify(res.data),
        );

        fetchVteps();
      } catch (err) {
        if (showLoader) {
          toast.error(err.response?.data?.error || "Failed to load interfaces");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [routerId, interfaces.length, fetchVteps],
  );

  useEffect(() => {
    fetchInterfaces();

    const interval = setInterval(() => {
      if (
        modal?.type !== "view" &&
        modal?.type !== "edit" &&
        modal?.type !== "vtep-manager" &&
        modal?.type !== "vtep-add" &&
        modal?.type !== "vtep-edit" &&
        !confirmModal
      ) {
        fetchInterfaces(false);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [fetchInterfaces, modal?.type, confirmModal]);

  const refreshAll = async (showLoader = true) => {
    await fetchInterfaces(showLoader);
    await fetchVteps();
  };

  const toggleInterface = async (iface, keepViewOpen = false) => {
    const action = iface.disabled === "true" ? "enable" : "disable";

    setConfirmModal({
      title: `${action === "enable" ? "Enable" : "Disable"} Interface`,
      message: `Are you sure you want to ${action} interface "${iface.name}"?`,
      confirmText: action === "enable" ? "Enable" : "Disable",
      danger: action === "disable",
      onConfirm: async () => {
        setConfirmModal(null);

        try {
          await api.put(`/routers/${routerId}/interfaces/toggle`, {
            id: iface[".id"],
            enabled: iface.disabled === "true",
          });

          toast.success(
            `Interface ${iface.disabled === "true" ? "enabled" : "disabled"}`,
          );

          const res = await api.get(`/routers/${routerId}/interfaces`);
          setInterfaces(res.data);

          const updatedIface = res.data.find(
            (i) => i[".id"] === iface[".id"] || i.name === iface.name,
          );

          if (keepViewOpen && updatedIface) {
            setModal({ type: "view", data: updatedIface });
          }
        } catch (err) {
          toast.error(err.response?.data?.error || "Toggle failed");
        }
      },
    });
  };

  const disconnectPPPInterface = async (
    iface,
    closeAfterDisconnect = false,
  ) => {
    setConfirmModal({
      title: "Disconnect PPPoE User",
      message: `Are you sure you want to disconnect PPP user on interface "${iface.name}"?`,
      confirmText: "Disconnect",
      danger: true,
      onConfirm: async () => {
        setConfirmModal(null);

        try {
          await api.post(`/routers/${routerId}/interfaces/ppp-disconnect`, {
            interfaceName: iface.name,
          });

          toast.success("PPP user disconnected");

          if (closeAfterDisconnect) {
            setModal(null);
          }

          fetchInterfaces(false);
        } catch (err) {
          toast.error(err.response?.data?.error || "Disconnect failed");
        }
      },
    });
  };

  const saveInterface = async (form) => {
    try {
      const payload = Object.fromEntries(
        Object.entries(form).filter(
          ([, value]) => value !== undefined && value !== null && value !== "",
        ),
      );

      if (!payload[".id"] && payload.type === "vlan") {
        delete payload.mtu;
      }

      if (payload[".id"]) {
        await api.put(`/routers/${routerId}/interfaces`, {
          id: payload[".id"],
          ...payload,
        });

        toast.success("Interface updated");

        const res = await api.get(`/routers/${routerId}/interfaces`);
        setInterfaces(res.data);
        setModal(null);
        return;
      }

      await api.post(`/routers/${routerId}/interfaces`, payload);
      toast.success("Interface created");
      setModal(null);
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.error || "Save failed");
      throw err;
    }
  };

  const removeInterface = async (iface, closeAfterRemove = false) => {
    setConfirmModal({
      title: "Delete Interface",
      message: `Are you sure you want to delete interface "${iface.name}"?`,
      confirmText: "Delete",
      danger: true,
      onConfirm: async () => {
        setConfirmModal(null);

        try {
          await api.delete(
            `/routers/${routerId}/interfaces/${encodeURIComponent(
              iface[".id"],
            )}?type=${encodeURIComponent(iface.type || "")}`,
          );

          toast.success("Interface removed");

          if (closeAfterRemove) {
            setModal(null);
          }

          refreshAll();
        } catch (err) {
          toast.error(err.response?.data?.error || "Remove failed");
        }
      },
    });
  };

  const saveVtep = async (form) => {
    try {
      const payload = Object.fromEntries(
        Object.entries(form).filter(
          ([, value]) => value !== undefined && value !== null && value !== "",
        ),
      );

      if (payload[".id"]) {
        await api.put(
          `/routers/${routerId}/interfaces/vxlan/vteps/${encodeURIComponent(
            payload[".id"],
          )}`,
          payload,
        );

        toast.success("VTEP updated");
      } else {
        await api.post(`/routers/${routerId}/interfaces/vxlan/vteps`, payload);
        toast.success("VTEP created");
      }

      await fetchVteps();
      setModal({ type: "vtep-manager" });
    } catch (err) {
      toast.error(err.response?.data?.error || "VTEP save failed");
      throw err;
    }
  };

  const removeVtep = (vtep) => {
    setConfirmModal({
      title: "Delete VXLAN VTEP",
      message: `Are you sure you want to delete VTEP "${vtep["remote-ip"]}" from "${vtep.interface}"?`,
      confirmText: "Delete",
      danger: true,
      onConfirm: async () => {
        setConfirmModal(null);

        try {
          await api.delete(
            `/routers/${routerId}/interfaces/vxlan/vteps/${encodeURIComponent(
              vtep[".id"],
            )}`,
          );

          toast.success("VTEP removed");
          await fetchVteps();
          setModal({ type: "vtep-manager" });
        } catch (err) {
          toast.error(err.response?.data?.error || "VTEP remove failed");
        }
      },
    });
  };

  const filtered = interfaces.filter((i) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      !search ||
      i.name?.toLowerCase().includes(searchText) ||
      i.type?.toLowerCase().includes(searchText) ||
      i.comment?.toLowerCase().includes(searchText);

    const matchesType =
      typeFilter === "all" || getInterfaceGroup(i) === typeFilter;

    return matchesSearch && matchesType;
  });

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-4 w-full">
        <input
          className="input w-[340px] shrink-0"
          placeholder="Search interfaces..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          className="select w-[180px] shrink-0"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="all">All interfaces</option>
          <option value="physical">Physical</option>
          <option value="vlan">VLAN</option>
          <option value="vxlan">VXLAN</option>
          <option value="other">Other</option>
        </select>

        <button
          type="button"
          onClick={fetchInterfaces}
          className="btn-icon shrink-0"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>

        <div className="flex items-center gap-2 text-xs text-cyan-400 whitespace-nowrap w-[105px] shrink-0">
          {refreshing ? (
            <>
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
              </span>
              <span>Refreshing...</span>
            </>
          ) : (
            <span className="invisible">Refreshing...</span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setModal({ type: "vtep-manager" })}
            className="btn-secondary shrink-0 whitespace-nowrap"
          >
            <Network className="w-4 h-4" />
            VTEPs
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: "add" })}
            className="btn-primary shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Interface
          </button>
        </div>
      </div>

      <div className="table-container overflow-hidden">
        <div className="min-w-full">
          <div className="grid grid-cols-[38%_10%_12%_18%_12%_10%] bg-slate-800 text-slate-400 text-xs font-semibold uppercase tracking-wider border-b border-slate-700">
            <div className="px-6 py-4">Name</div>
            <div className="px-6 py-4">Type</div>
            <div className="px-6 py-4">Status</div>
            <div className="px-6 py-4">IP Address</div>
            <div className="pl-0 pr-6 py-4">Comment</div>
            <div className="pl-0 pr-6 py-4">Actions</div>
          </div>

          {loading ? (
            <div className="px-6 py-10">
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
                    Connecting to router interfaces
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Reading interface, VLAN, VXLAN and IP address data...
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
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-10 text-center text-slate-500">
              No interfaces found
            </div>
          ) : (
            filtered.map((iface) => (
              <div
                key={iface[".id"] || iface.name}
                className="grid grid-cols-[38%_10%_12%_18%_12%_10%] items-center border-b border-slate-800 hover:bg-slate-800/30"
              >
                <div className="px-6 py-4 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`status-dot shrink-0 ${
                        iface.running === "true" ? "online" : "offline"
                      }`}
                    />
                    <span className="font-mono text-sm text-slate-200 truncate">
                      {iface.name}
                    </span>
                  </div>
                </div>

                <div className="px-6 py-4">
                  <TypeBadge type={iface.type} />
                </div>

                <div className="px-6 py-4">
                  <span
                    className={
                      iface.running === "true"
                        ? "text-emerald-400 text-xs"
                        : "text-slate-500 text-xs"
                    }
                  >
                    {iface.running === "true" ? "Running" : "Not running"}
                  </span>
                </div>

                <div className="px-6 py-4 font-mono text-xs">
                  {iface.ipAddresses?.length
                    ? iface.ipAddresses.map((ip) => (
                        <div key={ip[".id"]}>{ip.address}</div>
                      ))
                    : "—"}
                </div>

                <div className="px-6 py-4 text-slate-500 text-xs truncate">
                  {iface.comment || "—"}
                </div>

                <div className="px-6 py-4">
                  <div className="flex gap-1 justify-end">
                    <button
                      type="button"
                      onClick={() => setModal({ type: "view", data: iface })}
                      className="btn-icon text-blue-400 hover:text-blue-300"
                      title="View"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (isPPPInterface(iface)) {
                          disconnectPPPInterface(iface);
                        } else {
                          toggleInterface(iface);
                        }
                      }}
                      className={`btn-icon ${
                        isPPPInterface(iface)
                          ? "text-red-400"
                          : iface.disabled === "true"
                            ? "text-emerald-400"
                            : "text-red-400"
                      }`}
                      title={
                        isPPPInterface(iface)
                          ? "Disconnect PPP"
                          : iface.disabled === "true"
                            ? "Enable"
                            : "Disable"
                      }
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>

                    {!isPPPInterface(iface) && (
                      <button
                        type="button"
                        onClick={() => removeInterface(iface)}
                        className="btn-icon text-red-400"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {modal?.type === "add" && (
        <InterfaceFormModal
          interfaces={interfaces}
          onClose={() => setModal(null)}
          onSave={saveInterface}
        />
      )}

      {modal?.type === "edit" && (
        <InterfaceFormModal
          key={modal.data?.[".id"] || modal.data?.name}
          iface={modal.data}
          interfaces={interfaces}
          onClose={() => setModal(null)}
          onSave={saveInterface}
        />
      )}

      {modal?.type === "view" && (
        <InterfaceViewModal
          iface={modal.data}
          routerId={routerId}
          onClose={() => setModal(null)}
          onEdit={(iface) => {
            setModal({ type: "edit", data: { ...iface } });
          }}
          onToggle={(iface) => toggleInterface(iface, true)}
          onDelete={(iface) => removeInterface(iface, true)}
          onDisconnectPPP={(iface) => disconnectPPPInterface(iface, true)}
        />
      )}

      {modal?.type === "vtep-manager" && (
        <VtepManagerModal
          vteps={vteps}
          vxlanInterfaces={vxlanInterfaces}
          onClose={() => setModal(null)}
          onAdd={() => setModal({ type: "vtep-add" })}
          onEdit={(vtep) => setModal({ type: "vtep-edit", data: vtep })}
          onDelete={removeVtep}
        />
      )}

      {modal?.type === "vtep-add" && (
        <VtepFormModal
          vxlanInterfaces={vxlanInterfaces}
          onClose={() => setModal({ type: "vtep-manager" })}
          onSave={saveVtep}
        />
      )}

      {modal?.type === "vtep-edit" && (
        <VtepFormModal
          vtep={modal.data}
          vxlanInterfaces={vxlanInterfaces}
          onClose={() => setModal({ type: "vtep-manager" })}
          onSave={saveVtep}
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