import { useState, useRef } from "react";
import { useParams } from "react-router-dom";
import {
  Wrench,
  Search,
  Route,
  Globe,
  TerminalSquare,
  Send,
  Loader,
  Square,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";

const TABS = [
  { id: "ping", label: "Ping", icon: Search },
  { id: "traceroute", label: "Traceroute", icon: Route },
  { id: "dns", label: "DNS Lookup", icon: Globe },
  { id: "terminal", label: "Terminal", icon: TerminalSquare },
];

function PingTool({ routerId }) {
  const [address, setAddress] = useState("");
  const [mode, setMode] = useState("4");
  const [customCount, setCustomCount] = useState(10);
  const [intervalMode, setIntervalMode] = useState("1");
  const [customInterval, setCustomInterval] = useState(1);
  const [customIntervalUnit, setCustomIntervalUnit] = useState("s");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showLog, setShowLog] = useState(false);

  const cancelRef = useRef(false);
  const runningRef = useRef(false);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const normalizeResults = (data) => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
  };

  const getIntervalMs = () => {
    if (intervalMode === "custom") {
      const value = Math.max(Number(customInterval) || 1, 1);

      if (customIntervalUnit === "ms") {
        return value;
      }

      return value * 1000;
    }

    return Math.max(Number(intervalMode) || 1, 1) * 1000;
  };

  const parsePingTime = (value) => {
    const text = String(value || "")
      .trim()
      .toLowerCase();

    if (!text) return null;

    const msMatch = text.match(/([\d.]+)\s*ms/);
    const usMatch = text.match(/([\d.]+)\s*us/);

    let totalMs = 0;

    if (msMatch) totalMs += Number(msMatch[1]) || 0;
    if (usMatch) totalMs += (Number(usMatch[1]) || 0) / 1000;

    if (!msMatch && !usMatch) {
      const number = Number(text.replace(/[^0-9.]/g, ""));
      return Number.isFinite(number) ? number : null;
    }

    return Number.isFinite(totalMs) ? totalMs : null;
  };

  const formatMs = (value) => {
    if (!Number.isFinite(value)) return "—";
    return `${value.toFixed(1)}ms`;
  };

  const pingOnce = async () => {
    const res = await api.post(`/routers/${routerId}/tools/ping`, {
      address,
      count: 1,
    });

    return normalizeResults(res.data);
  };

  const run = async () => {
    if (!address.trim()) {
      return toast.error("Enter an address");
    }

    if (runningRef.current) return;

    const intervalMs = getIntervalMs();
    const intervalSeconds = intervalMs / 1000;

    setLoading(true);
    setResults([]);
    cancelRef.current = false;
    runningRef.current = true;

    try {
      if (mode === "infinity") {
        while (!cancelRef.current) {
          try {
            const oneResult = await pingOnce();

            if (cancelRef.current) break;

            setResults((prev) => [...prev, ...oneResult]);
          } catch (err) {
            if (!cancelRef.current) {
              setResults((prev) => [
                ...prev,
                {
                  status: "timeout",
                  host: address,
                  time: "",
                  ttl: "",
                  error:
                    err.response?.data?.error || err.message || "Ping failed",
                },
              ]);
            }
          }

          if (!cancelRef.current) {
            await sleep(intervalMs);
          }
        }
      } else {
        const count = mode === "custom" ? Number(customCount) || 4 : 4;

        const res = await api.post(`/routers/${routerId}/tools/ping`, {
          address,
          count,
          interval: `${intervalSeconds}s`,
        });

        setResults(normalizeResults(res.data));
      }
    } catch (err) {
      toast.error(err.response?.data?.error || "Ping failed");
    } finally {
      setLoading(false);
      cancelRef.current = false;
      runningRef.current = false;
    }
  };

  const cancelPing = () => {
    cancelRef.current = true;
    setLoading(false);
  };

  const total = results.length;
  const loss = total ? results.filter((r) => r.status === "timeout").length : 0;
  const successResults = results.filter((r) => r.status !== "timeout");

  const pingTimes = successResults
    .map((r) => parsePingTime(r.time))
    .filter((n) => Number.isFinite(n));

  const minLatency = pingTimes.length ? Math.min(...pingTimes) : null;
  const maxLatency = pingTimes.length ? Math.max(...pingTimes) : null;
  const avgLatency = pingTimes.length
    ? pingTimes.reduce((sum, n) => sum + n, 0) / pingTimes.length
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <input
          className="input flex-1 min-w-[260px]"
          placeholder="IP address or hostname"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !loading && run()}
          disabled={loading}
        />

        <select
          className="select w-40"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          disabled={loading}
        >
          <option value="4">4 pings</option>
          <option value="custom">Custom</option>
          <option value="infinity">Infinity</option>
        </select>

        {mode === "custom" && (
          <input
            className="input w-32"
            type="number"
            min="1"
            max="999"
            placeholder="Count"
            value={customCount}
            onChange={(e) => setCustomCount(e.target.value)}
            disabled={loading}
          />
        )}

        <select
          className="select w-40"
          value={intervalMode}
          onChange={(e) => setIntervalMode(e.target.value)}
          disabled={loading}
        >
          <option value="1">1s interval</option>
          <option value="2">2s interval</option>
          <option value="5">5s interval</option>
          <option value="10">10s interval</option>
          <option value="custom">Custom interval</option>
        </select>

        {intervalMode === "custom" && (
          <div className="flex gap-2">
            <input
              className="input w-28"
              type="number"
              min="1"
              placeholder={customIntervalUnit === "ms" ? "Millisec" : "Seconds"}
              value={customInterval}
              onChange={(e) => setCustomInterval(e.target.value)}
              disabled={loading}
            />

            <select
              className="select w-24"
              value={customIntervalUnit}
              onChange={(e) => setCustomIntervalUnit(e.target.value)}
              disabled={loading}
            >
              <option value="s">s</option>
              <option value="ms">ms</option>
            </select>
          </div>
        )}

        {loading && mode === "infinity" ? (
          <button onClick={cancelPing} className="btn-danger">
            <X className="w-4 h-4" />
            Cancel
          </button>
        ) : (
          <button onClick={run} disabled={loading} className="btn-primary">
            {loading ? (
              <Loader className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Ping
          </button>
        )}
      </div>

      {results.length > 0 && (
        <div>
          <div className="flex flex-wrap gap-4 mb-3 text-sm">
            <span className="text-slate-400">
              Sent: <strong className="text-slate-200">{results.length}</strong>
            </span>

            <span className="text-slate-400">
              Loss:{" "}
              <strong
                className={loss > 0 ? "text-red-400" : "text-emerald-400"}
              >
                {((loss / results.length) * 100).toFixed(0)}%
              </strong>
            </span>

            <span className="text-slate-400">
              Min:{" "}
              <strong className="text-slate-200">{formatMs(minLatency)}</strong>
            </span>

            <span className="text-slate-400">
              Avg:{" "}
              <strong className="text-slate-200">{formatMs(avgLatency)}</strong>
            </span>

            <span className="text-slate-400">
              Max:{" "}
              <strong className="text-slate-200">{formatMs(maxLatency)}</strong>
            </span>

            {loading && mode === "infinity" && (
              <span className="text-blue-400">Running until cancel...</span>
            )}
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className="text-blue-400 hover:text-blue-300 font-semibold"
            >
              {showLog ? "Hide Log" : "Show Log"}
            </button>
          </div>

          {showLog && (
            <div className="terminal max-h-72 overflow-y-auto">
              {results.map((r, i) => (
                <div
                  key={i}
                  className={`terminal-line text-xs ${
                    r.status === "timeout" ? "text-red-400" : "text-green-400"
                  }`}
                >
                  {r.status === "timeout"
                    ? `Request timeout for seq ${i + 1}`
                    : `Reply from ${r.host || address}: time=${r.time}ms ttl=${r.ttl || "—"}`}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TracerouteTool({ routerId }) {
  const [address, setAddress] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showLog, setShowLog] = useState(false);

  const cancelTraceRef = useRef(false);
  const runningTraceRef = useRef(false);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const normalizeResults = (data) => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
  };

  const run = async () => {
    if (!address.trim()) return toast.error("Enter an address");
    if (runningTraceRef.current) return;

    setLoading(true);
    setResults([]);
    setShowLog(true);
    cancelTraceRef.current = false;
    runningTraceRef.current = true;

    try {
      while (!cancelTraceRef.current) {
        try {
          const res = await api.post(`/routers/${routerId}/tools/traceroute`, {
            address,
          });

          if (cancelTraceRef.current) break;

          const list = normalizeResults(res.data);

          setResults((prev) => [
            ...prev,
            {
              type: "header",
              text: `Trace started ${new Date().toLocaleTimeString()}`,
            },
            ...list,
          ]);
        } catch (err) {
          if (!cancelTraceRef.current) {
            setResults((prev) => [
              ...prev,
              {
                type: "error",
                text:
                  err.response?.data?.error ||
                  err.message ||
                  "Traceroute failed",
              },
            ]);
          }
        }

        if (!cancelTraceRef.current) {
          await sleep(3000);
        }
      }
    } finally {
      setLoading(false);
      cancelTraceRef.current = false;
      runningTraceRef.current = false;
    }
  };

  const cancelTrace = () => {
    cancelTraceRef.current = true;
    setLoading(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <input
          className="input flex-1"
          placeholder="IP address or hostname"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !loading && run()}
          disabled={loading}
        />

        {loading ? (
          <button onClick={cancelTrace} className="btn-danger">
            <X className="w-4 h-4" />
            Cancel
          </button>
        ) : (
          <button
            onClick={run}
            disabled={!address.trim()}
            className="btn-primary"
          >
            <Route className="w-4 h-4" />
            Trace
          </button>
        )}
      </div>

      {results.length > 0 && (
        <div>
          <div className="flex items-center gap-4 mb-3 text-sm">
            <span className="text-slate-400">
              Runs:{" "}
              <strong className="text-slate-200">
                {results.filter((r) => r.type === "header").length}
              </strong>
            </span>

            {loading && (
              <span className="text-blue-400">Tracing until cancel...</span>
            )}

            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className="text-blue-400 hover:text-blue-300 font-semibold"
            >
              {showLog ? "Hide Log" : "Show Log"}
            </button>
          </div>

          {showLog && (
            <div className="terminal max-h-80 overflow-y-auto">
              {results.map((hop, i) => {
                if (hop.type === "header") {
                  return (
                    <div
                      key={i}
                      className="terminal-line text-xs text-blue-400 font-semibold"
                    >
                      ---- {hop.text} ----
                    </div>
                  );
                }

                if (hop.type === "error") {
                  return (
                    <div key={i} className="terminal-line text-xs text-red-400">
                      {hop.text}
                    </div>
                  );
                }

                return (
                  <div key={i} className="terminal-line text-xs flex gap-4">
                    <span className="text-slate-600 w-5">
                      {hop.hop || i + 1}
                    </span>

                    <span className="text-cyan-400 w-36">
                      {hop.host || hop.address || "*"}
                    </span>

                    <span className="text-slate-400">
                      {hop.loss !== undefined ? `loss=${hop.loss}%` : ""}
                    </span>

                    <span className="text-green-400">
                      {hop.last ? `${hop.last}ms` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DNSLookup({ routerId }) {
  const [name, setName] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!name) return toast.error("Enter a hostname");

    setLoading(true);
    setResults([]);

    try {
      const res = await api.get(
        `/routers/${routerId}/tools/dns?name=${encodeURIComponent(name)}`,
      );
      setResults(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast.error(err.response?.data?.error || "DNS lookup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <input
          className="input flex-1"
          placeholder="Hostname (e.g. google.com)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && run()}
        />

        <button onClick={run} disabled={loading} className="btn-primary">
          {loading ? (
            <Loader className="w-4 h-4 animate-spin" />
          ) : (
            <Globe className="w-4 h-4" />
          )}
          Lookup
        </button>
      </div>

      {results.length > 0 && (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Address</th>
                <th>TTL</th>
                <th>Type</th>
              </tr>
            </thead>

            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td className="font-mono text-xs">{r.name}</td>
                  <td className="font-mono text-xs text-emerald-400">
                    {r.address || r.data}
                  </td>
                  <td className="text-slate-400">{r.ttl}</td>
                  <td>
                    <span className="badge-blue">{r.type || "A"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const ALLOWED_COMMANDS = [
  "/system/resource/print",
  "/interface/print",
  "/ppp/active/print",
  "/ip/address/print",
  "/ip/route/print",
  "/system/identity/print",
  "/log/print",
  "/ip/dns/print",
];

function Terminal({ routerId }) {
  const [input, setInput] = useState("");
  const [history, setHistory] = useState([
    { type: "system", text: "MikroTik RouterOS Web Terminal" },
    {
      type: "system",
      text: "Type a command. Only read-only commands are allowed.",
    },
    { type: "system", text: "" },
  ]);
  const [loading, setLoading] = useState(false);
  const [histIndex, setHistIndex] = useState(-1);
  const [cmdHistory, setCmdHistory] = useState([]);
  const bottomRef = useRef(null);

  const run = async () => {
    if (!input.trim()) return;

    const cmd = input.trim();

    setHistory((h) => [
      ...h,
      { type: "prompt", text: `[admin@router] > ${cmd}` },
    ]);
    setCmdHistory((h) => [cmd, ...h]);
    setInput("");
    setHistIndex(-1);
    setLoading(true);

    try {
      const res = await api.post(`/routers/${routerId}/tools/terminal`, {
        command: cmd,
      });

      const output = res.data.output;

      if (Array.isArray(output) && output.length > 0) {
        output.forEach((row) => {
          const line = Object.entries(row)
            .filter(([k]) => !k.startsWith("."))
            .map(([k, v]) => `  ${k.padEnd(25)} ${v}`)
            .join("\n");

          setHistory((h) => [...h, { type: "output", text: line }]);
        });
      } else {
        setHistory((h) => [...h, { type: "output", text: "(no output)" }]);
      }
    } catch (err) {
      setHistory((h) => [
        ...h,
        {
          type: "error",
          text: err.response?.data?.error || "Command failed",
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(
        () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
        50,
      );
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      run();
      return;
    }

    if (e.key === "ArrowUp") {
      const idx = Math.min(histIndex + 1, cmdHistory.length - 1);
      setHistIndex(idx);
      setInput(cmdHistory[idx] || "");
    }

    if (e.key === "ArrowDown") {
      const idx = Math.max(histIndex - 1, -1);
      setHistIndex(idx);
      setInput(idx === -1 ? "" : cmdHistory[idx]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="text-xs text-slate-600">
        Allowed: {ALLOWED_COMMANDS.join(" · ")}
      </div>

      <div className="terminal h-96 overflow-y-auto">
        {history.map((line, i) => (
          <div
            key={i}
            className={`terminal-line text-xs leading-5 whitespace-pre-wrap ${
              line.type === "prompt"
                ? "terminal-prompt"
                : line.type === "error"
                  ? "terminal-error"
                  : line.type === "output"
                    ? "terminal-output"
                    : "text-slate-500"
            }`}
          >
            {line.text}
          </div>
        ))}

        {loading && (
          <div className="terminal-line text-xs text-slate-500">Running...</div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2">
        <span className="text-blue-400 text-sm font-mono pt-2">&gt;</span>

        <input
          className="input font-mono text-sm"
          placeholder="/command/print"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
          list="cmd-suggestions"
          autoFocus
        />

        <datalist id="cmd-suggestions">
          {ALLOWED_COMMANDS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <button
          onClick={run}
          disabled={loading || !input}
          className="btn-primary"
        >
          {loading ? (
            <Loader className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
}

export default function ToolsPage() {
  const { routerId } = useParams();
  const [tab, setTab] = useState("ping");

  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <h1 className="page-title flex items-center gap-2">
          <Wrench className="w-5 h-5 text-blue-400" />
          Network Tools
        </h1>
        <p className="page-subtitle">Diagnostics and utilities</p>
      </div>

      <div className="flex gap-1 p-1 bg-slate-800/50 rounded-lg w-fit mb-6">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
              tab === id
                ? "bg-blue-600 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="card">
        {tab === "ping" && <PingTool routerId={routerId} />}
        {tab === "traceroute" && <TracerouteTool routerId={routerId} />}
        {tab === "dns" && <DNSLookup routerId={routerId} />}
        {tab === "terminal" && <Terminal routerId={routerId} />}
      </div>
    </div>
  );
}
