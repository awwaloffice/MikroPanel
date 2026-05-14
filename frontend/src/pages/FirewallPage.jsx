import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  RefreshCw,
  Plus,
  Trash2,
  Edit,
  Power,
  Eye,
  Server,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";

function isDisabled(item) {
  return item?.disabled === "true" || item?.disabled === "yes";
}

function cleanPayload(form) {
  const clean = {};

  Object.entries(form || {}).forEach(([key, value]) => {
    if (key === ".id") return;
    if (value === undefined || value === null) return;

    let text = String(value).trim();

    // Remove accidental quote from pasted values
    text = text.replace(/^['"`]+|['"`]+$/g, "");

    if (text === "") return;

    // RouterOS NAT does not need "any" values. Empty means any.
    if (text.toLowerCase() === "any") return;

    clean[key] = text;
  });

  return clean;
}
function rid(id) {
  return encodeURIComponent(id);
}

function withTimeout(promise, ms = 12000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Request timeout")), ms),
    ),
  ]);
}

function cleanQueuePayload(form) {
  const allowedKeys = [
    "name",
    "target",
    "dst",
    "max-limit",
    "priority",
    "queue",
    "comment",
    "disabled",
  ];

  const clean = {};

  allowedKeys.forEach((key) => {
    const value = form?.[key];

    if (value === undefined || value === null) return;
    if (String(value).trim() === "") return;

    clean[key] = String(value).trim();
  });

  return clean;
}
function normalizeRosValue(value) {
  return String(value || "")
    .trim()
    .replace(/^['"`]+|['"`]+$/g, "")
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/_/g, "-")
    .toLowerCase();
}

function cleanNatPayload(form) {
  const allowedKeys = [
    "chain",
    "action",
    "protocol",
    "src-address",
    "dst-address",
    "src-port",
    "dst-port",
    "to-addresses",
    "to-ports",
    "in-interface",
    "out-interface",
    "comment",
    "disabled",
  ];

  const clean = {};

  allowedKeys.forEach((key) => {
    const value = form?.[key];
    if (value === undefined || value === null) return;

    let text = String(value)
      .trim()
      .replace(/^['"`]+|['"`]+$/g, "")
      .replace(/[‐‑‒–—―]/g, "-");

    if (text === "") return;
    if (["any", "—", "-", "0.0.0.0", "0.0.0.0/0"].includes(text.toLowerCase()))
      return;

    clean[key] = text;
  });

  const chain = normalizeRosValue(clean.chain || form?.chain);
  if (chain === "srcnat" || chain === "src-nat") clean.chain = "srcnat";
  else if (chain === "dstnat" || chain === "dst-nat") clean.chain = "dstnat";
  else clean.chain = form?.[".id"] ? undefined : "srcnat";

  const action = normalizeRosValue(clean.action || form?.action);
  if (action === "masquerade") clean.action = "masquerade";
  else if (action === "src-nat" || action === "srcnat")
    clean.action = "src-nat";
  else if (action === "dst-nat" || action === "dstnat")
    clean.action = "dst-nat";
  else if (action === "netmap") clean.action = "netmap";
  else if (action === "redirect") clean.action = "redirect";
  else clean.action = form?.[".id"] ? undefined : "masquerade";

  const protocol = normalizeRosValue(clean.protocol || form?.protocol);
  if (["tcp", "udp", "icmp"].includes(protocol)) clean.protocol = protocol;
  else delete clean.protocol;

  // Port fields only work with tcp/udp in RouterOS NAT.
  if (!["tcp", "udp"].includes(clean.protocol)) {
    delete clean["src-port"];
    delete clean["dst-port"];
    delete clean["to-ports"];
  }

  // Keep only valid numeric port lists/ranges: 80,443 or 1000-2000
  ["src-port", "dst-port", "to-ports"].forEach((key) => {
    if (!clean[key]) return;
    const value = String(clean[key]).replace(/\s+/g, "");
    if (/^\d{1,5}([,-]\d{1,5})*$/.test(value)) {
      clean[key] = value;
    } else {
      delete clean[key];
    }
  });

  if (clean.action === "masquerade") {
    delete clean["to-addresses"];
    delete clean["to-ports"];
  }

  // dst-nat/redirect are normally matched before routing, so out-interface often causes errors.
  if (clean.chain === "dstnat") {
    delete clean["out-interface"];
  }

  // srcnat normally uses out-interface, not in-interface.
  if (clean.chain === "srcnat") {
    delete clean["in-interface"];
  }

  Object.keys(clean).forEach((key) => {
    if (
      clean[key] === undefined ||
      clean[key] === null ||
      String(clean[key]).trim() === ""
    ) {
      delete clean[key];
    }
  });

  return clean;
}
function ConfirmModal({
  title,
  message,
  confirmText,
  danger,
  onCancel,
  onConfirm,
}) {
  const [saving, setSaving] = useState(false);

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  };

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
          <p className="text-sm text-slate-400 leading-6">{message}</p>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary"
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={saving}
            className={danger ? "btn-danger" : "btn-primary"}
          >
            {saving ? "Please wait..." : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

function ActionBadge({ action }) {
  if (!action) return null;

  const map = {
    masquerade: "badge-blue",
    "src-nat": "badge-blue",
    "dst-nat": "badge-purple",
    netmap: "badge-purple",
    redirect: "badge-yellow",
  };

  return <span className={map[action] || "badge-gray"}>{action}</span>;
}
function natAddressDisplay(value) {
  const text = String(value || "").trim();

  if (
    text === "" ||
    text === "0.0.0.0/0" ||
    text === "0.0.0.0" ||
    text.toLowerCase() === "any" ||
    text === "—" ||
    text === "-"
  ) {
    return "any";
  }

  return text;
}

function RuleModal({ rule, interfaces = [], onClose, onSave }) {
  const [form, setForm] = useState(
    rule
      ? {
          ...rule,
          "src-address": natAddressDisplay(rule["src-address"]),
          "dst-address": natAddressDisplay(rule["dst-address"]),
          "to-addresses": rule["to-addresses"] || rule["to-address"] || "",
        }
      : {
          chain: "srcnat",
          action: "masquerade",
          protocol: "",
          "src-address": "any",
          "dst-address": "any",
          "src-port": "",
          "dst-port": "",
          "to-addresses": "",
          "to-ports": "",
          "in-interface": "",
          "out-interface": "",
          comment: "",
        },
  );

  const [saving, setSaving] = useState(false);

  // Use only exact RouterOS interface names.
  // Do NOT use default-name or .id here because RouterOS NAT interface fields
  // can reject partial/ambiguous values like "INT".
  const interfaceOptions = Array.from(
    new Set(
      interfaces.map((item) => String(item.name || "").trim()).filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const isValidInterface = (value) => {
    const text = String(value || "").trim();
    if (!text) return true;
    return interfaceOptions.includes(text);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const nextForm = { ...form };

    // If an old/invalid interface value exists, clear it before saving.
    if (!isValidInterface(nextForm["in-interface"])) {
      nextForm["in-interface"] = "";
    }

    if (!isValidInterface(nextForm["out-interface"])) {
      nextForm["out-interface"] = "";
    }

    // MikroTik NAT rule rules:
    // srcnat/masquerade uses out-interface, not in-interface.
    // dstnat/port-forward uses in-interface, not out-interface.
    if (nextForm.chain === "srcnat") {
      nextForm["in-interface"] = "";
    }

    if (nextForm.chain === "dstnat") {
      nextForm["out-interface"] = "";
    }

    setSaving(true);

    try {
      await onSave(nextForm);
    } catch {
      // error toast already shown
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
          <h2 className="font-semibold">{rule ? "Edit" : "Add"} NAT Rule</h2>
          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <datalist id="nat-address-options">
            <option value="any" />
          </datalist>
          <div className="modal-body grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Chain *</label>
              <select
                className="select"
                value={form.chain || "srcnat"}
                onChange={(e) => {
                  const chain = e.target.value;

                  setForm((f) => ({
                    ...f,
                    chain,
                    "in-interface": chain === "srcnat" ? "" : f["in-interface"],
                    "out-interface":
                      chain === "dstnat" ? "" : f["out-interface"],
                  }));
                }}
              >
                <option value="srcnat">srcnat</option>
                <option value="dstnat">dstnat</option>
              </select>
            </div>

            <div>
              <label className="form-label">Action *</label>
              <select
                className="select"
                value={form.action || "masquerade"}
                onChange={(e) =>
                  setForm((f) => ({ ...f, action: e.target.value }))
                }
              >
                <option value="masquerade">masquerade</option>
                <option value="src-nat">src-nat</option>
                <option value="dst-nat">dst-nat</option>
                <option value="netmap">netmap</option>
                <option value="redirect">redirect</option>
              </select>
            </div>

            <div>
              <label className="form-label">Src Address</label>
              <input
                className="input"
                list="nat-address-options"
                placeholder="any or IP address"
                value={form["src-address"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "src-address": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">Dst Address</label>
              <input
                className="input"
                list="nat-address-options"
                placeholder="any or IP address"
                value={form["dst-address"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "dst-address": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">To Address</label>
              <input
                className="input"
                placeholder="192.168.1.10"
                value={form["to-addresses"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "to-addresses": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">Out Interface</label>
              <select
                className="select"
                value={
                  form.chain === "dstnat" ? "" : form["out-interface"] || ""
                }
                disabled={form.chain === "dstnat"}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "out-interface": e.target.value }))
                }
              >
                <option value="">Any / none</option>
                {interfaceOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              
            </div>

            <div>
              <label className="form-label">Protocol</label>
              <select
                className="select"
                value={form.protocol || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, protocol: e.target.value }))
                }
              >
                <option value="">any</option>
                <option value="tcp">tcp</option>
                <option value="udp">udp</option>
                <option value="icmp">icmp</option>
              </select>
            </div>

            <div>
              <label className="form-label">Dst Port</label>
              <input
                className="input"
                placeholder="80,443"
                value={form["dst-port"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "dst-port": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">Src Port</label>
              <input
                className="input"
                value={form["src-port"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "src-port": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">To Ports</label>
              <input
                className="input"
                value={form["to-ports"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "to-ports": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">In Interface</label>
              <select
                className="select"
                value={
                  form.chain === "srcnat" ? "" : form["in-interface"] || ""
                }
                disabled={form.chain === "srcnat"}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "in-interface": e.target.value }))
                }
              >
                <option value="">Any / none</option>
                {interfaceOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label">Comment</label>
              <input
                className="input"
                value={form.comment || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, comment: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save NAT Rule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ViewRuleModal({ rule, onClose, onEdit }) {
  const Detail = ({ label, value }) => (
    <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
      <div className="text-xs text-slate-500 mb-1">{label}</div>
      <div className="text-sm text-slate-200 font-mono break-all">
        {value || "—"}
      </div>
    </div>
  );

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal max-w-2xl">
        <div className="modal-header">
          <h2 className="font-semibold">NAT Rule Details</h2>
          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <div className="modal-body">
          <div className="grid grid-cols-2 gap-3">
            <Detail label="Protocol" value={rule.protocol || "any"} />
            <Detail label="In Interface" value={rule["in-interface"]} />
            <Detail label="Out Interface" value={rule["out-interface"]} />
            <Detail
              label="To Address"
              value={rule["to-addresses"] || rule["to-address"]}
            />
            <Detail label="Src Port" value={rule["src-port"]} />
            <Detail label="Dst Port" value={rule["dst-port"]} />
            <Detail label="To Ports" value={rule["to-ports"]} />
            <Detail label="Disabled" value={isDisabled(rule) ? "Yes" : "No"} />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>

          <button type="button" onClick={onEdit} className="btn-primary">
            <Edit className="w-4 h-4" />
            Edit Rule
          </button>
        </div>
      </div>
    </div>
  );
}

function QueueModal({ queue, queueTypes, interfaces = [], onClose, onSave }) {
  const splitPair = (value = "") => {
    const parts = String(value || "").split("/");

    return {
      upload: parts[0] || "",
      download: parts[1] !== undefined ? parts[1] : parts[0] || "",
    };
  };

  const normalizeRateInput = (value) => {
    const raw = String(value || "").trim();

    if (!raw) return "";

    return raw.toUpperCase();
  };

  const initialMaxLimit = splitPair(queue?.["max-limit"] || "");
  const initialQueueType = splitPair(queue?.queue || "");

  const [form, setForm] = useState(
    queue
      ? {
          ".id": queue[".id"],
          name: queue.name || "",
          target: queue.target || "",
          dst: queue.dst || "",
          uploadMaxLimit: displayRateValue(initialMaxLimit.upload),
          downloadMaxLimit: displayRateValue(initialMaxLimit.download),
          priority: queue.priority || "8/8",
          uploadQueueType: initialQueueType.upload,
          downloadQueueType: initialQueueType.download,
          comment: queue.comment || "",
        }
      : {
          name: "",
          target: "",
          dst: "",
          uploadMaxLimit: "",
          downloadMaxLimit: "",
          priority: "8/8",
          uploadQueueType: "",
          downloadQueueType: "",
          comment: "",
        },
  );

  const [saving, setSaving] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  const [dstOpen, setDstOpen] = useState(false);

  const queueTypeNames = queueTypes.map((q) => q.name).filter(Boolean);

  const interfaceNames = interfaces
    .map((item) => item.name || item["default-name"] || item[".id"])
    .filter(Boolean);

  const targetOptions = ["0.0.0.0/0", ...interfaceNames].filter(
    (name, index, arr) => {
      if (!name) return false;
      return arr.indexOf(name) === index;
    },
  );

  const dstOptions = interfaceNames.filter((name, index, arr) => {
    if (!name) return false;
    return arr.indexOf(name) === index;
  });

  const filteredTargetOptions = targetOptions.filter((name) =>
    String(name)
      .toLowerCase()
      .includes(String(form.target || "").toLowerCase()),
  );

  const filteredDstOptions = dstOptions.filter((name) =>
    String(name)
      .toLowerCase()
      .includes(String(form.dst || "").toLowerCase()),
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const uploadMaxLimit = normalizeRateInput(form.uploadMaxLimit);
      const downloadMaxLimit = normalizeRateInput(form.downloadMaxLimit);
      const uploadQueueType = form.uploadQueueType || "";
      const downloadQueueType = form.downloadQueueType || "";

      const payload = {
        ".id": form[".id"],
        name: form.name,
        target: form.target,
        dst: form.dst,
        priority: form.priority,
        comment: form.comment,
      };

      if (uploadMaxLimit || downloadMaxLimit) {
        payload["max-limit"] = `${uploadMaxLimit || "0"}/${downloadMaxLimit || "0"}`;
      }

      if (uploadQueueType || downloadQueueType) {
        payload.queue = `${uploadQueueType || "default"}/${downloadQueueType || "default"}`;
      }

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
            {queue ? "Edit" : "Add"} Simple Queue
          </h2>
          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Name *</label>
              <input
                className="input"
                required
                value={form.name || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>

            <div className="relative">
              <label className="form-label">Target *</label>

              <div className="relative">
                <input
                  className="input pr-11"
                  required
                  placeholder="0.0.0.0/0, IP address, subnet, or interface"
                  value={form.target || ""}
                  onFocus={() => setTargetOpen(true)}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, target: e.target.value }));
                    setTargetOpen(true);
                  }}
                  onBlur={() => {
                    setTimeout(() => setTargetOpen(false), 150);
                  }}
                />

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setTargetOpen((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  ▾
                </button>
              </div>

              {targetOpen && (
                <div className="absolute z-[9999] mt-2 w-full max-h-72 overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 shadow-2xl shadow-black/40">
                  {filteredTargetOptions.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-slate-500">
                      No interface found
                    </div>
                  ) : (
                    filteredTargetOptions.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setForm((f) => ({ ...f, target: name }));
                          setTargetOpen(false);
                        }}
                        className={`w-full px-4 py-3 text-left text-sm font-medium transition ${
                          form.target === name
                            ? "bg-blue-600/20 text-blue-200"
                            : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        {name}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="form-label">Upload Max Limit</label>
              <input
                className="input"
                placeholder="100M"
                value={form.uploadMaxLimit || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, uploadMaxLimit: e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">Download Max Limit</label>
              <input
                className="input"
                placeholder="100K"
                value={form.downloadMaxLimit || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, downloadMaxLimit: e.target.value }))
                }
              />
            </div>

            <div className="relative">
              <label className="form-label">Dst Address / Interface</label>

              <div className="relative">
                <input
                  className="input pr-11"
                  placeholder="0.0.0.0/0 or interface"
                  value={form.dst || ""}
                  onFocus={() => setDstOpen(true)}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, dst: e.target.value }));
                    setDstOpen(true);
                  }}
                  onBlur={() => {
                    setTimeout(() => setDstOpen(false), 150);
                  }}
                />

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setDstOpen((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  ▾
                </button>
              </div>

              {dstOpen && (
                <div className="absolute z-[9999] mt-2 w-full max-h-72 overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 shadow-2xl shadow-black/40">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setForm((f) => ({ ...f, dst: "" }));
                      setDstOpen(false);
                    }}
                    className="w-full px-4 py-3 text-left text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  >
                    Clear / none
                  </button>

                  {filteredDstOptions.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-slate-500">
                      No interface found
                    </div>
                  ) : (
                    filteredDstOptions.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setForm((f) => ({ ...f, dst: name }));
                          setDstOpen(false);
                        }}
                        className={`w-full px-4 py-3 text-left text-sm font-medium transition ${
                          form.dst === name
                            ? "bg-blue-600/20 text-blue-200"
                            : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        {name}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="form-label">Priority</label>
              <select
                className="select"
                value={form.priority || "8/8"}
                onChange={(e) =>
                  setForm((f) => ({ ...f, priority: e.target.value }))
                }
              >
                {["1/1", "2/2", "3/3", "4/4", "5/5", "6/6", "7/7", "8/8"].map(
                  (p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label className="form-label">Upload Queue Type</label>
              <select
                className="select"
                value={form.uploadQueueType || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, uploadQueueType: e.target.value }))
                }
              >
                <option value="">default</option>
                {queueTypeNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label">Download Queue Type</label>
              <select
                className="select"
                value={form.downloadQueueType || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, downloadQueueType: e.target.value }))
                }
              >
                <option value="">default</option>
                {queueTypeNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label className="form-label">Comment</label>
              <input
                className="input"
                value={form.comment || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, comment: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save Queue"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function QueueTypeModal({ item, onClose, onSave }) {
  const [form, setForm] = useState(
    item
      ? {
          ...item,
          "pcq-rate": displayRateValue(item?.["pcq-rate"] || ""),
          "pcq-limit": item?.["pcq-limit"] || "",
          "pcq-total-limit": item?.["pcq-total-limit"] || "",
          "pcq-classifier": item?.["pcq-classifier"] || "dst-address",
        }
      : {
          name: "",
          kind: "pcq",
          "pcq-rate": "",
          "pcq-limit": "",
          "pcq-total-limit": "",
          "pcq-classifier": "dst-address",
        },
  );

  const [saving, setSaving] = useState(false);
  const kinds = ["pcq", "pfifo", "bfifo", "sfq", "red"];
  const classifiers = ["src-address", "dst-address", "src-port", "dst-port"];

  const classifierValues = String(form["pcq-classifier"] || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const toggleClassifier = (value) => {
    const exists = classifierValues.includes(value);
    const next = exists
      ? classifierValues.filter((item) => item !== value)
      : [...classifierValues, value];

    setForm((f) => ({
      ...f,
      "pcq-classifier": next.join(","),
    }));
  };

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
      <div className="modal max-w-xl">
        <div className="modal-header">
          <h2 className="font-semibold">{item ? "Edit" : "Add"} Queue Type</h2>
          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Name *</label>
              <input
                className="input"
                required
                value={form.name || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">Kind</label>
              <select
                className="select"
                value={form.kind || "pcq"}
                onChange={(e) =>
                  setForm((f) => ({ ...f, kind: e.target.value }))
                }
              >
                {kinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label">Rate</label>
              <input
                className="input"
                placeholder="10M"
                value={form["pcq-rate"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "pcq-rate": e.target.value }))
                }
              />
            </div>

            <div>
              <label className="form-label">Queue Size</label>
              <input
                className="input"
                placeholder="50KiB"
                value={form["pcq-limit"] || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, "pcq-limit": e.target.value }))
                }
              />
            </div>

            <div className="col-span-2">
              <label className="form-label">Total Queue Size</label>
              <input
                className="input"
                placeholder="2000KiB"
                value={form["pcq-total-limit"] || ""}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    "pcq-total-limit": e.target.value,
                  }))
                }
              />
            </div>

            <div className="col-span-2">
              <label className="form-label">PCQ Classifier</label>

              <div className="grid grid-cols-4 gap-3 mt-2">
                {classifiers.map((classifier) => {
                  const checked = classifierValues.includes(classifier);

                  return (
                    <label
                      key={classifier}
                      className={`h-[48px] flex items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold cursor-pointer transition ${
                        checked
                          ? "border-blue-500 bg-blue-500/15 text-blue-200"
                          : "border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-blue-500"
                        checked={checked}
                        onChange={() => toggleClassifier(classifier)}
                      />
                      <span className="whitespace-nowrap">{classifier}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save Queue Type"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RouterPortModal({ port, onClose, onSave }) {
  const [form, setForm] = useState(
    port || {
      name: "",
      port: "",
      address: "",
    },
  );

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
      <div className="modal max-w-xl">
        <div className="modal-header">
          <h2 className="font-semibold">Edit Router Port</h2>
          <button type="button" onClick={onClose} className="btn-icon">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Service</label>
              <input className="input" value={form.name || ""} disabled />
            </div>

            <div>
              <label className="form-label">Port</label>
              <input
                className="input"
                value={form.port || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, port: e.target.value }))
                }
              />
            </div>

            <div className="col-span-2">
              <label className="form-label">Allowed Address</label>
              <input
                className="input"
                placeholder="0.0.0.0/0 or blank"
                value={form.address || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, address: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : "Save Router Port"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function speedParts(value) {
  if (!value) {
    return { number: "0", unit: "kbps" };
  }

  const raw = String(value).trim().toLowerCase();

  if (raw === "0" || raw === "0bps" || raw === "0 bps") {
    return { number: "0", unit: "kbps" };
  }

  const number = Number(raw.replace(/[^0-9.]/g, ""));

  if (!Number.isFinite(number) || number <= 0) {
    return { number: "0", unit: "kbps" };
  }

  const kbps = number / 1000;

  if (kbps >= 1000) {
    return {
      number: (kbps / 1000).toFixed(2),
      unit: "Mbps",
    };
  }

  return {
    number: kbps.toFixed(1),
    unit: "kbps",
  };
}
function rateText(value) {
  if (!value || value === "0") return "0 kbps";

  const number = Number(String(value).replace(/[^0-9.]/g, ""));

  if (!Number.isFinite(number) || number <= 0) {
    return "0 kbps";
  }

  const kbps = number / 1000;

  if (kbps >= 1000) {
    return `${(kbps / 1000).toFixed(2)} Mbps`;
  }

  return `${kbps.toFixed(1)} kbps`;
}
function displayRateValue(value) {
  if (!value || value === "0") return "";

  const raw = String(value).trim();

  if (raw.toLowerCase().includes("k") || raw.toLowerCase().includes("m")) {
    return raw;
  }

  const number = Number(raw.replace(/[^0-9.]/g, ""));

  if (!Number.isFinite(number) || number <= 0) return raw;

  const kbps = number / 1000;

  if (kbps >= 1000) {
    return `${(kbps / 1000).toFixed(2)}M`;
  }

  return `${kbps.toFixed(0)}k`;
}

function saveRateValue(value) {
  if (!value) return "";

  const raw = String(value).trim().toLowerCase();

  if (raw.endsWith("m")) {
    const number = Number(raw.replace(/[^0-9.]/g, ""));
    return Number.isFinite(number) ? String(number * 1000000) : value;
  }

  if (raw.endsWith("k")) {
    const number = Number(raw.replace(/[^0-9.]/g, ""));
    return Number.isFinite(number) ? String(number * 1000) : value;
  }

  return value;
}

function SpeedCell({ value, colorClass }) {
  const speed = speedParts(value);

  return (
    <div className={`font-mono text-xs leading-5 ${colorClass}`}>
      <div>{speed.number}</div>
      <div>{speed.unit}</div>
    </div>
  );
}
function TargetCell({ target }) {
  const items = String(target || "—")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return (
    <div
      className="font-mono text-xs text-slate-400 leading-5 max-h-10 overflow-hidden"
      title={items.join("\n")}
    >
      {items.length === 0
        ? "—"
        : items.map((item, index) => (
            <div key={`${item}-${index}`} className="whitespace-nowrap">
              {item}
            </div>
          ))}
    </div>
  );
}

export default function FirewallPage() {
  const { routerId } = useParams();

  const [activeTab, setActiveTab] = useState("queues");
  const [rules, setRules] = useState([]);
  const [queues, setQueues] = useState([]);
  const [queueTypes, setQueueTypes] = useState([]);
  const [routerPorts, setRouterPorts] = useState([]);
  const [interfaces, setInterfaces] = useState([]);
  const [queueTraffic, setQueueTraffic] = useState({});
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [viewRule, setViewRule] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [search, setSearch] = useState("");

  const fetchNat = useCallback(async () => {
    const res = await api.get(`/routers/${routerId}/firewall/nat`);
    setRules(Array.isArray(res.data) ? res.data : []);
  }, [routerId]);

  const fetchQueues = useCallback(async () => {
    const [queuesRes, typesRes] = await Promise.all([
      api.get(`/routers/${routerId}/extra/queues`),
      api.get(`/routers/${routerId}/extra/queue-types`),
    ]);

    setQueues(Array.isArray(queuesRes.data) ? queuesRes.data : []);
    setQueueTypes(Array.isArray(typesRes.data) ? typesRes.data : []);
  }, [routerId]);

  const fetchRouterPorts = useCallback(async () => {
    const res = await api.get(`/routers/${routerId}/extra/router-ports`);
    setRouterPorts(Array.isArray(res.data) ? res.data : []);
  }, [routerId]);

  const fetchInterfaces = useCallback(async () => {
    const res = await api.get(`/routers/${routerId}/interfaces`);
    setInterfaces(Array.isArray(res.data) ? res.data : []);
  }, [routerId]);

  const fetchAll = useCallback(async () => {
    setLoading(true);

    try {
      await Promise.allSettled([
        withTimeout(fetchNat(), 8000),
        withTimeout(fetchQueues(), 12000),
        withTimeout(fetchRouterPorts(), 8000),
        withTimeout(fetchInterfaces(), 8000),
      ]);
    } finally {
      setLoading(false);
    }
  }, [fetchNat, fetchQueues, fetchRouterPorts, fetchInterfaces]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (activeTab !== "queues") return;
    if (modal || confirm) return;

    let busy = false;

    const timer = setInterval(async () => {
      if (busy) return;

      busy = true;
      try {
        await withTimeout(fetchQueues(), 10000);
      } catch {
        // ignore auto-refresh error
      } finally {
        busy = false;
      }
    }, 10000);

    return () => clearInterval(timer);
  }, [activeTab, fetchQueues, modal, confirm]);

  useEffect(() => {
    if (activeTab !== "routerPorts") return;
    if (modal || confirm) return;

    let busy = false;

    const timer = setInterval(async () => {
      if (busy) return;

      busy = true;
      try {
        await withTimeout(fetchRouterPorts(), 8000);
      } catch {
        // ignore auto-refresh error
      } finally {
        busy = false;
      }
    }, 10000);

    return () => clearInterval(timer);
  }, [activeTab, fetchRouterPorts, modal, confirm]);

  useEffect(() => {
    if (activeTab !== "queues") return;
    if (modal || confirm) return;

    let alive = true;
    let busy = false;

    const loadTraffic = async () => {
      if (busy) return;

      busy = true;

      try {
        const res = await api.get(`/routers/${routerId}/extra/queues-traffic`);

        if (!alive) return;

        const next = {};

        (Array.isArray(res.data) ? res.data : []).forEach((item) => {
          if (!item.id) return;

          next[item.id] = {
            upload: item.upload,
            download: item.download,
            rate: item.rate,
          };
        });

        setQueueTraffic(next);
      } catch {
        // ignore realtime traffic errors
      } finally {
        busy = false;
      }
    };

    loadTraffic();

    const timer = setInterval(loadTraffic, 3000);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [activeTab, routerId, modal, confirm]);

  const saveNatRule = async (form) => {
    try {
      const payload = cleanNatPayload(form);

      const normalizeAny = (value) => {
        const text = String(value || "").trim();

        if (
          text === "" ||
          text.toLowerCase() === "any" ||
          text.toLowerCase() === "any / none" ||
          text === "0.0.0.0/0" ||
          text === "0.0.0.0" ||
          text === "—" ||
          text === "-"
        ) {
          return "";
        }

        return text;
      };

      const selectedInInterface = normalizeAny(form["in-interface"]);
      const selectedOutInterface = normalizeAny(form["out-interface"]);

      // Make sure chain/action use exact RouterOS values.
      if (payload.action === "dst_nat") payload.action = "dst-nat";
      if (payload.action === "src_nat") payload.action = "src-nat";
      if (payload.chain === "dst_nat") payload.chain = "dstnat";
      if (payload.chain === "src_nat") payload.chain = "srcnat";
      if (payload.chain === "dst-nat") payload.chain = "dstnat";
      if (payload.chain === "src-nat") payload.chain = "srcnat";

      // Add/update interface only when it is valid for the selected NAT chain.
      // srcnat/masquerade: out-interface is valid, in-interface must be cleared.
      // dstnat/port-forward: in-interface is valid, out-interface must be cleared.
      if (payload.chain === "srcnat") {
        if (selectedOutInterface) {
          payload["out-interface"] = selectedOutInterface;
        }

        delete payload["in-interface"];
      }

      if (payload.chain === "dstnat") {
        if (selectedInInterface) {
          payload["in-interface"] = selectedInInterface;
        }

        delete payload["out-interface"];
      }

      if (form[".id"]) {
        const clearableFields = [
          "src-address",
          "dst-address",
          "to-addresses",
          "src-port",
          "dst-port",
          "to-ports",
          "in-interface",
          "out-interface",
          "protocol",
        ];

        clearableFields.forEach((key) => {
          const value = String(form[key] || "")
            .trim()
            .toLowerCase();

          if (
            value === "" ||
            value === "any" ||
            value === "any / none" ||
            value === "0.0.0.0/0" ||
            value === "0.0.0.0" ||
            value === "—" ||
            value === "-"
          ) {
            payload[key] = "";
          }
        });

        // Force-clear incompatible existing RouterOS fields when editing.
        if (payload.chain === "srcnat") {
          payload["in-interface"] = "";

          if (selectedOutInterface) {
            payload["out-interface"] = selectedOutInterface;
          }
        }

        if (payload.chain === "dstnat") {
          payload["out-interface"] = "";

          if (selectedInInterface) {
            payload["in-interface"] = selectedInInterface;
          }
        }

        await withTimeout(
          api.put(
            `/routers/${routerId}/firewall/nat/${rid(form[".id"])}`,
            payload,
          ),
          12000,
        );

        toast.success("NAT rule updated");
      } else {
        // For new rules, never send empty keys.
        Object.keys(payload).forEach((key) => {
          if (payload[key] === "") {
            delete payload[key];
          }
        });

        await withTimeout(
          api.post(`/routers/${routerId}/firewall/nat`, payload),
          12000,
        );

        toast.success("NAT rule created");
      }

      setModal(null);
      await fetchNat();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || "Save failed");
      throw err;
    }
  };
  const toggleNatRule = async (rule) => {
    const disabled = isDisabled(rule);

    setConfirm({
      title: `${disabled ? "Enable" : "Disable"} NAT Rule?`,
      message: `Are you sure you want to ${disabled ? "enable" : "disable"} this NAT rule${
        rule.comment ? ` "${rule.comment}"` : ""
      }?`,
      confirmText: disabled ? "Enable" : "Disable",
      danger: !disabled,
      onConfirm: async () => {
        try {
          await api.put(
            `/routers/${routerId}/firewall/nat/${rid(rule[".id"])}`,
            {
              disabled: disabled ? "no" : "yes",
            },
          );
          toast.success(disabled ? "NAT rule enabled" : "NAT rule disabled");
          setConfirm(null);
          fetchNat();
        } catch (err) {
          toast.error(err.response?.data?.error || "Action failed");
        }
      },
    });
  };

  const deleteNatRule = async (rule) => {
    setConfirm({
      title: "Delete NAT Rule?",
      message: `Are you sure you want to delete this NAT rule${
        rule.comment ? ` "${rule.comment}"` : ""
      }? This action cannot be undone.`,
      confirmText: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/firewall/nat/${rid(rule[".id"])}`,
          );
          toast.success("NAT rule deleted");
          setConfirm(null);
          fetchNat();
        } catch (err) {
          toast.error(err.response?.data?.error || "Delete failed");
        }
      },
    });
  };
  const saveQueue = async (form) => {
    try {
      const payload = cleanQueuePayload(form);

      if (form[".id"]) {
        await api.put(
          `/routers/${routerId}/extra/queues/${rid(form[".id"])}`,
          payload,
        );
        toast.success("Queue updated");
      } else {
        await api.post(`/routers/${routerId}/extra/queues`, payload);
        toast.success("Queue created");
      }

      setModal(null);
      fetchQueues();
    } catch (err) {
      toast.error(err.response?.data?.error || "Save queue failed");
      throw err;
    }
  };
  const toggleQueue = async (queue) => {
    const disabled = isDisabled(queue);

    setConfirm({
      title: `${disabled ? "Enable" : "Disable"} Queue?`,
      message: `Are you sure you want to ${disabled ? "enable" : "disable"} queue "${
        queue.name || queue[".id"]
      }"?`,
      confirmText: disabled ? "Enable" : "Disable",
      danger: !disabled,
      onConfirm: async () => {
        try {
          await api.put(
            `/routers/${routerId}/extra/queues/${rid(queue[".id"])}/toggle`,
            {
              enabled: disabled,
            },
          );

          toast.success(disabled ? "Queue enabled" : "Queue disabled");
          setConfirm(null);
          fetchQueues();
        } catch (err) {
          toast.error(err.response?.data?.error || "Queue action failed");
        }
      },
    });
  };

  const deleteQueue = async (queue) => {
    setConfirm({
      title: "Delete Queue?",
      message: `Are you sure you want to delete queue "${
        queue.name || queue[".id"]
      }"? This action cannot be undone.`,
      confirmText: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/extra/queues/${rid(queue[".id"])}`,
          );

          toast.success("Queue deleted");
          setConfirm(null);
          fetchQueues();
        } catch (err) {
          toast.error(err.response?.data?.error || "Delete queue failed");
        }
      },
    });
  };

  const saveQueueType = async (form) => {
    try {
      const payload = cleanPayload({
        name: form.name,
        kind: form.kind,
        "pcq-rate": saveRateValue(form["pcq-rate"]),
        "pcq-limit": form["pcq-limit"],
        "pcq-total-limit": form["pcq-total-limit"],
        "pcq-classifier": form["pcq-classifier"],
      });

      if (form[".id"]) {
        await api.put(
          `/routers/${routerId}/extra/queue-types/${rid(form[".id"])}`,
          payload,
        );
        toast.success("Queue type updated");
      } else {
        await api.post(`/routers/${routerId}/extra/queue-types`, payload);
        toast.success("Queue type created");
      }

      setModal(null);
      fetchQueues();
    } catch (err) {
      toast.error(err.response?.data?.error || "Save queue type failed");
      throw err;
    }
  };

  const deleteQueueType = async (item) => {
    setConfirm({
      title: "Delete Queue Type?",
      message: `Are you sure you want to delete queue type "${item.name || item[".id"]}"?`,
      confirmText: "Delete",
      danger: true,
      onConfirm: async () => {
        try {
          await api.delete(
            `/routers/${routerId}/extra/queue-types/${rid(item[".id"])}`,
          );
          toast.success("Queue type deleted");
          setConfirm(null);
          fetchQueues();
        } catch (err) {
          toast.error(err.response?.data?.error || "Delete queue type failed");
        }
      },
    });
  };

  const saveRouterPort = async (form) => {
    try {
      const payload = cleanPayload({
        port: form.port,
        address: form.address,
        disabled: form.disabled,
      });

      await api.put(
        `/routers/${routerId}/extra/router-ports/${form[".id"]}`,
        payload,
      );
      toast.success("Router port updated");
      setModal(null);
      fetchRouterPorts();
    } catch (err) {
      toast.error(err.response?.data?.error || "Save router port failed");
      throw err;
    }
  };
  const toggleRouterPort = async (port) => {
    const disabled = isDisabled(port);

    setConfirm({
      title: `${disabled ? "Enable" : "Disable"} Router Port?`,
      message: `Are you sure you want to ${disabled ? "enable" : "disable"} ${port.name} service?`,
      confirmText: disabled ? "Enable" : "Disable",
      danger: !disabled,
      onConfirm: async () => {
        try {
          await api.put(
            `/routers/${routerId}/extra/router-ports/${port[".id"]}/toggle`,
            {
              enabled: disabled,
            },
          );
          toast.success(
            disabled ? "Router port enabled" : "Router port disabled",
          );
          setConfirm(null);
          fetchRouterPorts();
        } catch (err) {
          toast.error(err.response?.data?.error || "Router port action failed");
        }
      },
    });
  };

  const filteredNat = rules.filter(
    (r) =>
      !search ||
      r.chain?.toLowerCase().includes(search.toLowerCase()) ||
      r.action?.toLowerCase().includes(search.toLowerCase()) ||
      r["src-address"]?.toLowerCase().includes(search.toLowerCase()) ||
      r["dst-address"]?.toLowerCase().includes(search.toLowerCase()) ||
      r["to-addresses"]?.toLowerCase().includes(search.toLowerCase()) ||
      r["out-interface"]?.toLowerCase().includes(search.toLowerCase()) ||
      r.comment?.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredQueues = queues.filter(
    (q) =>
      !search ||
      q.name?.toLowerCase().includes(search.toLowerCase()) ||
      q.target?.toLowerCase().includes(search.toLowerCase()) ||
      q.queue?.toLowerCase().includes(search.toLowerCase()) ||
      q.comment?.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredQueueTypes = queueTypes.filter(
    (q) =>
      !search ||
      q.name?.toLowerCase().includes(search.toLowerCase()) ||
      q.kind?.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredRouterPorts = routerPorts.filter(
    (p) =>
      !search ||
      p.name?.toLowerCase().includes(search.toLowerCase()) ||
      p.port?.toLowerCase().includes(search.toLowerCase()) ||
      p.address?.toLowerCase().includes(search.toLowerCase()),
  );

  const renderActions = ({ disabled, onToggle, onEdit, onDelete }) => (
    <div className="flex items-center gap-1 min-w-[120px]">
      <button
        type="button"
        onClick={onToggle}
        className={`btn-icon ${disabled ? "text-red-400" : "text-emerald-400"}`}
        title={disabled ? "Enable" : "Disable"}
      >
        <Power className="w-3.5 h-3.5" />
      </button>

      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="btn-icon text-blue-400"
          title="Edit"
        >
          <Edit className="w-3.5 h-3.5" />
        </button>
      )}

      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="btn-icon text-red-400"
          title="Delete"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div className="animate-fade-in">
      <div className="flex flex-wrap items-center gap-2 mb-4 p-1.5 bg-slate-900/80 border border-slate-800 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("queues")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === "queues"
              ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          }`}
        >
          Queues ({queues.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("nat")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === "nat"
              ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          }`}
        >
          NAT ({rules.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("routerPorts")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === "routerPorts"
              ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          }`}
        >
          Router Ports ({routerPorts.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("queueTypes")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === "queueTypes"
              ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          }`}
        >
          Queue Types ({queueTypes.length})
        </button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <input
          className="input max-w-sm"
          placeholder="Search..."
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

        {activeTab === "nat" && (
          <button
            type="button"
            onClick={() => setModal({ type: "nat" })}
            className="btn-primary ml-auto"
          >
            <Plus className="w-4 h-4" />
            Add NAT Rule
          </button>
        )}

        {activeTab === "queues" && (
          <button
            type="button"
            onClick={() => setModal({ type: "queue" })}
            className="btn-primary ml-auto"
          >
            <Plus className="w-4 h-4" />
            Add Queue
          </button>
        )}

        {activeTab === "queueTypes" && (
          <button
            type="button"
            onClick={() => setModal({ type: "queueType" })}
            className="btn-primary ml-auto"
          >
            <Plus className="w-4 h-4" />
            Add Queue Type
          </button>
        )}
      </div>

      {activeTab === "nat" && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Chain &gt;&gt;&gt; Action</th>
                <th>Source</th>
                <th>Destination</th>
                <th>Port</th>
                <th>Comment</th>
                <th>To Address</th>
                <th>In</th>
                <th>Out</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-500">
                    Loading NAT rules...
                  </td>
                </tr>
              ) : filteredNat.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-500">
                    No NAT rules found
                  </td>
                </tr>
              ) : (
                filteredNat.map((r, idx) => {
                  const disabled = isDisabled(r);

                  return (
                    <tr
                      key={r[".id"] || idx}
                      className={disabled ? "opacity-50" : ""}
                    >
                      <td>
                        <div className="flex items-center gap-1.5">
                          <span className="badge-blue whitespace-nowrap">
                            {r.chain || "—"}
                          </span>
                          <span className="text-slate-500 mx-0">&gt;</span>
                          <span className="badge-blue whitespace-nowrap">
                            {r.action || "—"}
                          </span>
                        </div>
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {r["src-address"] || "any"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {r["dst-address"] || "any"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {r["dst-port"] || "—"}
                      </td>
                      <td className="text-slate-500 text-xs">
                        {r.comment || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {r["to-addresses"] || r["to-address"] || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {r["in-interface"] || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {r["out-interface"] || "—"}
                      </td>
                      <td>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => toggleNatRule(r)}
                            className={`btn-icon ${
                              disabled ? "text-red-400" : "text-emerald-400"
                            }`}
                            title={disabled ? "Enable" : "Disable"}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setViewRule(r)}
                            className="btn-icon text-blue-400"
                            title="View"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteNatRule(r)}
                            className="btn-icon text-red-400"
                            title="Delete"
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

      {activeTab === "queues" && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th className="w-[170px]">Target</th>
                <th className="w-[130px]">Out Iface</th>
                <th className="w-[180px]">Queue Type</th>
                <th>UL/TX</th>
                <th>DL/RX</th>
                <th>Comment</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-500">
                    Loading queues...
                  </td>
                </tr>
              ) : filteredQueues.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-500">
                    No queues found
                  </td>
                </tr>
              ) : (
                filteredQueues.map((q, idx) => {
                  const disabled = isDisabled(q);
                  const traffic = queueTraffic[q[".id"]] || {};

                  return (
                    <tr
                      key={q[".id"] || idx}
                      className={disabled ? "opacity-50" : ""}
                    >
                      <td className="font-medium text-slate-200">
                        {q.name || "—"}
                      </td>
                      <td className="w-[170px] max-w-[170px]">
                        <TargetCell target={q.target} />
                      </td>
                      <td className="w-[130px] max-w-[130px] font-mono text-xs text-slate-400">
                        {q.dst || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400 max-w-[180px] leading-5 break-words">
                        <div
                          className="max-h-10 overflow-hidden"
                          title={q.queue || "default"}
                        >
                          {q.queue || "default"}
                        </div>
                      </td>
                      <td>
                        <SpeedCell
                          value={traffic.upload}
                          colorClass="text-blue-400"
                        />
                      </td>
                      <td>
                        <SpeedCell
                          value={traffic.download}
                          colorClass="text-emerald-400"
                        />
                      </td>
                      <td className="text-slate-500 text-xs">
                        {q.comment || "—"}
                      </td>
                      <td>
                        {renderActions({
                          disabled,
                          onToggle: () => toggleQueue(q),
                          onEdit: () => setModal({ type: "queue", data: q }),
                          onDelete: () => deleteQueue(q),
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "queueTypes" && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Kind</th>
                <th>PCQ Rate</th>
                <th>Classifier</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500">
                    Loading queue types...
                  </td>
                </tr>
              ) : filteredQueueTypes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-500">
                    No queue types found
                  </td>
                </tr>
              ) : (
                filteredQueueTypes.map((item, idx) => (
                  <tr key={item[".id"] || idx}>
                    <td className="text-slate-600 text-xs">{idx + 1}</td>
                    <td className="font-medium text-slate-200">
                      {item.name || "—"}
                    </td>
                    <td>
                      <span className="badge-blue">{item.kind || "—"}</span>
                    </td>
                    <td className="font-mono text-xs text-slate-400">
                      {item["pcq-rate"] ? rateText(item["pcq-rate"]) : "—"}
                    </td>
                    <td className="font-mono text-xs text-slate-400">
                      {item["pcq-classifier"] || "—"}
                    </td>
                    <td>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setModal({ type: "queueType", data: item })
                          }
                          className="btn-icon text-blue-400"
                          title="Edit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteQueueType(item)}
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

      {activeTab === "routerPorts" && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Service</th>
                <th>Port</th>
                <th>Allowed Address</th>
                <th>Certificate</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-500">
                    Loading router ports...
                  </td>
                </tr>
              ) : filteredRouterPorts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-500">
                    No router ports found
                  </td>
                </tr>
              ) : (
                filteredRouterPorts.map((port, idx) => {
                  const disabled = isDisabled(port);

                  return (
                    <tr
                      key={port[".id"] || idx}
                      className={disabled ? "opacity-50" : ""}
                    >
                      <td className="text-slate-600 text-xs">{idx + 1}</td>
                      <td className="font-medium text-slate-200">
                        <div className="flex items-center gap-2">
                          <Server className="w-4 h-4 text-blue-400" />
                          {port.name || "—"}
                        </div>
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {port.port || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {port.address || "—"}
                      </td>
                      <td className="font-mono text-xs text-slate-400">
                        {port.certificate || "—"}
                      </td>
                      <td>
                        <span
                          className={disabled ? "badge-red" : "badge-green"}
                        >
                          {disabled ? "Disabled" : "Enabled"}
                        </span>
                      </td>
                      <td>
                        {renderActions({
                          disabled,
                          onToggle: () => toggleRouterPort(port),
                          onEdit: () =>
                            setModal({ type: "routerPort", data: port }),
                          onDelete: null,
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {modal?.type === "nat" && (
        <RuleModal
          rule={modal.data}
          interfaces={interfaces}
          onClose={() => setModal(null)}
          onSave={saveNatRule}
        />
      )}

      {modal?.type === "queue" && (
        <QueueModal
          queue={modal.data}
          queueTypes={queueTypes}
          interfaces={interfaces}
          onClose={() => setModal(null)}
          onSave={saveQueue}
        />
      )}

      {modal?.type === "queueType" && (
        <QueueTypeModal
          item={modal.data}
          onClose={() => setModal(null)}
          onSave={saveQueueType}
        />
      )}

      {modal?.type === "routerPort" && (
        <RouterPortModal
          port={modal.data}
          onClose={() => setModal(null)}
          onSave={saveRouterPort}
        />
      )}

      {viewRule && (
        <ViewRuleModal
          rule={viewRule}
          onClose={() => setViewRule(null)}
          onEdit={() => {
            setModal({ type: "nat", data: viewRule });
            setViewRule(null);
          }}
        />
      )}

      {confirm && (
        <ConfirmModal
          title={confirm.title}
          message={confirm.message}
          confirmText={confirm.confirmText}
          danger={confirm.danger}
          onCancel={() => setConfirm(null)}
          onConfirm={confirm.onConfirm}
        />
      )}
    </div>
  );
}
