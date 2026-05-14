import { useState, useEffect, useCallback, useRef } from "react";
import { useParams } from "react-router-dom";
import { RefreshCw, Download, Search, Activity } from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";

const TOPICS = [
  "",
  "firewall",
  "system",
  "error",
  "ppp",
  "interface",
  "dhcp",
  "critical",
  "warning",
  "info",
];

function getLogColor(topics = "") {
  if (topics.includes("error") || topics.includes("critical"))
    return "text-red-400";
  if (topics.includes("warning")) return "text-amber-400";
  if (topics.includes("firewall")) return "text-purple-400";
  if (topics.includes("ppp")) return "text-blue-400";
  if (topics.includes("dhcp")) return "text-cyan-400";
  if (topics.includes("interface")) return "text-green-400";
  return "text-slate-300";
}

function TopicBadge({ topics = "" }) {
  const t = topics.split(",")[0]?.trim() || "system";
  const colors = {
    error: "badge-red",
    critical: "badge-red",
    warning: "badge-yellow",
    firewall: "badge-purple",
    ppp: "badge-blue",
    dhcp: "badge-blue",
    interface: "badge-green",
    info: "badge-gray",
  };
  return <span className={colors[t] || "badge-gray"}>{t}</span>;
}

export default function LogsPage() {
  const { routerId } = useParams();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [topics, setTopics] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const intervalRef = useRef(null);
  const bottomRef = useRef(null);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (topics) params.set("topics", topics);
      if (search) params.set("search", search);
      const res = await api.get(`/routers/${routerId}/logs?${params}`);
      const list = Array.isArray(res.data) ? res.data : [];
      setLogs([...list].reverse());
    } catch (err) {
      if (!autoRefresh)
        toast.error(err.response?.data?.error || "Failed to load logs");
    } finally {
      setLoading(false);
    }
  }, [routerId, topics, search, autoRefresh]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(fetchLogs, 5000);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [autoRefresh, fetchLogs]);

  const exportLogs = () => {
    const text = logs
      .map((l) => `[${l.time}] [${l.topics}] ${l.message}`)
      .join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `router-logs-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-400" />
            System Logs
          </h1>
          <p className="page-subtitle">{logs.length} log entries</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchLogs} className="btn-icon">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={exportLogs} className="btn-secondary">
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-56"
            placeholder="Search messages..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select w-40"
          value={topics}
          onChange={(e) => setTopics(e.target.value)}
        >
          {TOPICS.map((t) => (
            <option key={t} value={t}>
              {t || "All topics"}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 cursor-pointer">
          <div
            onClick={() => setAutoRefresh((v) => !v)}
            className={`w-10 h-5 rounded-full transition-colors relative ${autoRefresh ? "bg-blue-600" : "bg-slate-700"}`}
          >
            <div
              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${autoRefresh ? "translate-x-5" : "translate-x-0.5"}`}
            />
          </div>
          <span className="text-sm text-slate-400">Auto refresh</span>
        </label>
      </div>

      {/* Log viewer */}
      <div className="terminal h-[500px]">
        {loading ? (
          <div className="flex items-center justify-center h-full text-slate-600">
            Loading logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="flex items-center justify-center h-full text-slate-600">
            No logs found
          </div>
        ) : (
          <div className="space-y-0.5">
            {logs.map((log, i) => (
              <div
                key={i}
                className="terminal-line flex gap-3 hover:bg-slate-800/40 px-1 rounded"
              >
                <span className="text-slate-600 text-xs w-28 flex-shrink-0 pt-0.5">
                  {log.time}
                </span>
                <span className="w-24 flex-shrink-0">
                  <TopicBadge topics={log.topics} />
                </span>
                <span className={`text-xs ${getLogColor(log.topics)}`}>
                  {log.message}
                </span>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>
    </div>
  );
}
