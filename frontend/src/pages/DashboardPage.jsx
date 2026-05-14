import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Cpu,
  Activity,
  Users,
  Clock,
  RefreshCw,
  Route,
  CalendarClock,
  Wifi,
  Thermometer,
  Zap,
  Router,
  Server,
  Database,
  ShieldCheck,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../services/api";
import {
  getSocket,
  subscribeRouter,
  unsubscribeRouter,
} from "../services/socket";

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color = "blue",
  percent,
  onClick,
}) {
  const colors = {
    blue: "bg-blue-500/10 border-blue-500/20 text-blue-400",
    green: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
    amber: "bg-amber-500/10 border-amber-500/20 text-amber-400",
    red: "bg-red-500/10 border-red-500/20 text-red-400",
    purple: "bg-purple-500/10 border-purple-500/20 text-purple-400",
    cyan: "bg-cyan-500/10 border-cyan-500/20 text-cyan-400",
  };

  const barColor =
    percent > 80 ? "bg-red-500" : percent > 60 ? "bg-amber-500" : "bg-blue-500";

  const CardTag = onClick ? "button" : "div";

  return (
    <CardTag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`stat-card text-left w-full ${
        onClick
          ? "cursor-pointer hover:border-blue-500/50 hover:bg-slate-800/70 hover:-translate-y-0.5 transition-all"
          : ""
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs text-slate-500 mb-1">{label}</p>
          <p className="text-2xl font-bold text-slate-100">{value}</p>
          {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
        </div>

        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center ${colors[color]}`}
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>

      {percent !== undefined && (
        <div className="progress-bar">
          <div
            className={`progress-fill ${barColor}`}
            style={{ width: `${Math.min(percent, 100)}%` }}
          />
        </div>
      )}
    </CardTag>
  );
}

function normalizePingPayload(ping) {
  if (Array.isArray(ping)) return ping;

  if (ping && typeof ping === "object") {
    if (Array.isArray(ping.data)) return ping.data;
    if (Array.isArray(ping.rows)) return ping.rows;
    if (Array.isArray(ping.result)) return ping.result;
    if (Array.isArray(ping.results)) return ping.results;
    if (Array.isArray(ping.ping)) return ping.ping;

    return [ping];
  }

  return [];
}

function parseNumber(value) {
  if (value === undefined || value === null) return 0;
  const n = parseFloat(String(value).replace(/[^\d.]/g, ""));
  return Number.isNaN(n) ? 0 : n;
}

function parsePingMs(value) {
  if (value === undefined || value === null || value === "") return 0;

  const text = String(value).trim().toLowerCase();

  // RouterOS sometimes returns 00:00:00.023
  if (/^\d+:\d+:\d+(\.\d+)?$/.test(text)) {
    const parts = text.split(":");
    const hours = Number(parts[0] || 0);
    const minutes = Number(parts[1] || 0);
    const seconds = Number(parts[2] || 0);
    return (hours * 3600 + minutes * 60 + seconds) * 1000;
  }

  // Example: 23ms100us
  if (text.includes("ms")) {
    const [msPart, afterMs] = text.split("ms");
    const ms = parseNumber(msPart);
    const us = afterMs?.includes("us") ? parseNumber(afterMs) / 1000 : 0;
    return ms + us;
  }

  // Example: 900us
  if (text.includes("us")) {
    return parseNumber(text) / 1000;
  }

  return parseNumber(text);
}

function getRowTimeMs(row) {
  return (
    parsePingMs(row.time) ||
    parsePingMs(row["time"]) ||
    parsePingMs(row["current"]) ||
    parsePingMs(row.current) ||
    parsePingMs(row["last"]) ||
    parsePingMs(row.last)
  );
}

function getSummaryValue(rows, keys) {
  for (const row of rows) {
    for (const key of keys) {
      if (
        row?.[key] !== undefined &&
        row?.[key] !== null &&
        row?.[key] !== ""
      ) {
        return row[key];
      }
    }
  }

  return undefined;
}

function isLostRow(row) {
  const status = String(
    row.status ||
      row.error ||
      row.message ||
      row["host-status"] ||
      row["packet-status"] ||
      "",
  ).toLowerCase();

  const hasTime = getRowTimeMs(row) > 0;

  if (
    status.includes("timeout") ||
    status.includes("timed out") ||
    status.includes("failed") ||
    status.includes("no-response") ||
    status.includes("no response") ||
    status.includes("unreachable") ||
    status.includes("packet rejected")
  ) {
    return true;
  }

  if (hasTime) return false;

  // If row has seq/host but no time, count it as lost.
  if (
    row.seq !== undefined ||
    row["seq"] !== undefined ||
    row.host !== undefined ||
    row.address !== undefined
  ) {
    return true;
  }

  return false;
}

function getPingStats(ping) {
  const rows = normalizePingPayload(ping);

  if (rows.length === 0) {
    return {
      loss: 0,
      currentMs: 0,
      avgMs: 0,
      maxMs: 0,
      msValues: [],
    };
  }

  const packetLossRaw = getSummaryValue(rows, [
    "packet-loss",
    "packetLoss",
    "loss",
    "lossPercent",
  ]);

  const sentRaw = getSummaryValue(rows, ["sent", "tx", "total"]);
  const receivedRaw = getSummaryValue(rows, ["received", "rx", "recv"]);

  const avgRaw = getSummaryValue(rows, ["avg-rtt", "avg", "average", "avgMs"]);
  const maxRaw = getSummaryValue(rows, ["max-rtt", "max", "maxMs"]);
  const currentRaw = getSummaryValue(rows, [
    "current-rtt",
    "current",
    "last",
    "time",
  ]);

  let loss = 0;

  if (packetLossRaw !== undefined) {
    loss = Math.round(parseNumber(packetLossRaw));
  } else if (sentRaw !== undefined && receivedRaw !== undefined) {
    const sent = parseNumber(sentRaw);
    const received = parseNumber(receivedRaw);

    loss = sent > 0 ? Math.round(((sent - received) / sent) * 100) : 0;
  } else {
    const pingRows = rows.filter((row) => {
      const hasTime = getRowTimeMs(row) > 0;
      const hasStatus =
        row.status !== undefined ||
        row.error !== undefined ||
        row.message !== undefined;
      const hasSeq =
        row.seq !== undefined ||
        row["seq"] !== undefined ||
        row.host !== undefined ||
        row.address !== undefined;

      return hasTime || hasStatus || hasSeq;
    });

    const lost = pingRows.filter((row) => isLostRow(row)).length;
    loss = pingRows.length ? Math.round((lost / pingRows.length) * 100) : 0;
  }

  const rowMsValues = rows
    .map((row) => getRowTimeMs(row))
    .filter((value) => value > 0);

  const avgMs = parsePingMs(avgRaw);
  const maxMs = parsePingMs(maxRaw);
  const currentMs = parsePingMs(currentRaw);

  let msValues = rowMsValues;

  // If router sends only summary values, still show graph from summary.
  if (msValues.length === 0 && (currentMs || avgMs || maxMs)) {
    msValues = [
      avgMs || currentMs || maxMs,
      currentMs || avgMs || maxMs,
    ].filter((v) => v > 0);
  }

  return {
    loss,
    currentMs:
      currentMs || (msValues.length ? msValues[msValues.length - 1] : 0),
    avgMs:
      avgMs ||
      (msValues.length
        ? msValues.reduce((sum, value) => sum + value, 0) / msValues.length
        : 0),
    maxMs: maxMs || (msValues.length ? Math.max(...msValues) : 0),
    msValues,
  };
}

function PingReportCard({ ping }) {
  const { loss, currentMs, avgMs, maxMs } = getPingStats(ping);


  const statusColor = loss > 20 ? "red" : loss > 0 ? "amber" : "green";

  const statusClass = {
    green: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    red: "text-red-400 bg-red-500/10 border-red-500/20",
  }[statusColor];

  return (
    <div className="stat-card xl:col-span-2">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 mb-1">Ping Report</p>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-2xl font-bold text-slate-100">8.8.8.8</p>

              <span
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${statusClass}`}
              >
                {loss}% loss
              </span>
            </div>

            <p className="text-xs text-slate-500 mt-1">
              Live latency and packet loss summary
            </p>
          </div>

          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center ${statusClass}`}
          >
            <Wifi className="w-5 h-5" />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
            <p className="text-xs text-slate-500 mb-1">Current</p>
            <p className="text-lg font-bold text-emerald-400 font-mono">
              {currentMs ? `${currentMs.toFixed(1)}ms` : "0ms"}
            </p>
          </div>

          <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
            <p className="text-xs text-slate-500 mb-1">Average</p>
            <p className="text-lg font-bold text-blue-400 font-mono">
              {avgMs ? `${avgMs.toFixed(1)}ms` : "0ms"}
            </p>
          </div>

          <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
            <p className="text-xs text-slate-500 mb-1">Maximum</p>
            <p className="text-lg font-bold text-amber-400 font-mono">
              {maxMs ? `${maxMs.toFixed(1)}ms` : "0ms"}
            </p>
          </div>
        </div>


      </div>
    </div>
  );
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  let i = 0;

  while (bytes > 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }

  return `${bytes.toFixed(1)} ${units[i]}`;
}

function formatUptime(secs) {
  if (!secs) return "—";

  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);

  return d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatSystemClock(clock) {
  if (!clock || Object.keys(clock).length === 0) {
    return {
      time: "—",
      date: "—",
      zone: "",
    };
  }

  return {
    time: clock.time || "—",
    date: clock.date || "—",
    zone: clock["time-zone-name"] || clock["time-zone-autodetect"] || "",
  };
}

function ActiveRoutesCard({ routes }) {
  const routeData =
    typeof routes === "object" && routes !== null
      ? routes
      : { total: routes || 0, static: 0, bgp: 0, ospf: 0, dac: 0 };

  return (
    <StatCard
      icon={Route}
      label="Active Routes"
      value={routeData.total || 0}
      sub={
        <span className="block mt-5 w-full max-w-[230px]">
          <span className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <span className="text-blue-400 whitespace-nowrap">
              Static: {routeData.static || 0}
            </span>

            <span className="text-emerald-400 whitespace-nowrap">
              BGP: {routeData.bgp || 0}
            </span>

            <span className="text-amber-400 whitespace-nowrap">
              OSPF: {routeData.ospf || 0}
            </span>

            <span className="text-purple-400 whitespace-nowrap">
              DAC: {routeData.dac || 0}
            </span>
          </span>
        </span>
      }
      color="cyan"
    />
  );
}


function getRouterStatus(data) {
  if (!data) {
    return {
      status: "unknown",
      label: "Unknown",
      description: "Waiting for router data",
      dot: "bg-slate-400",
      box: "bg-slate-500/10 border-slate-500/20 text-slate-300",
    };
  }

  const rawStatus = String(data.status || "").toLowerCase();

  if (rawStatus === "offline" || data.error) {
    return {
      status: "offline",
      label: "Offline",
      description: data.error || "Router is not reachable",
      dot: "bg-red-400",
      box: "bg-red-500/10 border-red-500/20 text-red-300",
    };
  }

  return {
    status: "online",
    label: "Online",
    description: "Router API connected",
    dot: "bg-emerald-400",
    box: "bg-emerald-500/10 border-emerald-500/20 text-emerald-300",
  };
}

function RouterStatusBadge({ data }) {
  const status = getRouterStatus(data);

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${status.box}`}
      title={status.description}
    >
      <span className="relative flex h-2.5 w-2.5">
        {status.status === "online" && (
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
        )}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${status.dot}`} />
      </span>

      <span>{status.label}</span>
    </div>
  );
}

function DashboardLoadingScreen() {
  return (
    <div className="min-h-[calc(100vh-90px)] flex items-center justify-center px-4">
      <div className="relative flex flex-col items-center">
        {/* Background glow */}
        <div className="absolute top-20 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-blue-500/10 blur-3xl dashboard-orb-glow" />
        <div className="absolute top-28 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-cyan-400/10 blur-2xl" />

        {/* Router orb */}
        <div className="relative mb-10 flex h-60 w-60 items-center justify-center">
          <span className="dashboard-orbit dashboard-orbit-one">
            <span />
          </span>
          <span className="dashboard-orbit dashboard-orbit-two">
            <span />
          </span>
          <span className="dashboard-orbit dashboard-orbit-three">
            <span />
          </span>

          <div className="absolute inset-0 rounded-full border border-blue-400/10" />
          <div className="absolute inset-8 rounded-full border border-cyan-300/10" />
          <div className="absolute inset-16 rounded-full border border-blue-300/10" />

          <div className="dashboard-connection-line dashboard-line-one" />
          <div className="dashboard-connection-line dashboard-line-two" />
          <div className="dashboard-connection-line dashboard-line-three" />
          <div className="dashboard-connection-line dashboard-line-four" />

          <div className="relative flex h-24 w-24 items-center justify-center rounded-[28px] border border-blue-400/30 bg-slate-900/80 shadow-[0_0_60px_rgba(59,130,246,0.28)] backdrop-blur-xl">
            <div className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-blue-500/20 via-transparent to-cyan-400/10" />
            <Router className="relative h-11 w-11 text-blue-300" />
          </div>
        </div>

        {/* Text only, no card */}
        <div className="relative text-center">
          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
            <span className="dashboard-text-pulse">
              Loading router information
            </span>
            <span className="flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 dashboard-loader-dot-1" />
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 dashboard-loader-dot-2" />
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 dashboard-loader-dot-3" />
            </span>
          </div>

          <div className="mx-auto mt-5 h-1.5 w-72 max-w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-300 to-blue-500 dashboard-modern-progress" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { routerId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [extra, setExtra] = useState({
    activeRoutes: { total: 0, static: 0, bgp: 0, ospf: 0, dac: 0 },
    systemClock: {},
    ntpServers: [],
    ping: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchExtraOnly = useCallback(async () => {
    try {
      const res = await api.get(`/routers/${routerId}/dashboard-extra`);
      setExtra(res.data);
    } catch (err) {
      // silent refresh fail
    }
  }, [routerId]);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const fetchDashboard = useCallback(
    async (retry = true, silent = false) => {
      if (!silent) {
        setLoading(true);
      }

      setRefreshing(true);

      const loadDashboardOnce = async () => {
        const dashboardRes = await api.get(`/routers/${routerId}/dashboard`);
        setData(dashboardRes.data);
        fetchExtraOnly();
      };

      try {
        await loadDashboardOnce();
        setLoading(false);
      } catch (err) {
        if (retry) {
          await sleep(1200);

          try {
            await loadDashboardOnce();
            setLoading(false);
            return;
          } catch {}
        }

        toast.error(err.response?.data?.error || "Failed to load dashboard");
        setLoading(false);
      } finally {
        setRefreshing(false);
      }
    },
    [routerId, fetchExtraOnly],
  );

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchExtraOnly();
    }, 10000);

    return () => clearInterval(interval);
  }, [fetchExtraOnly]);

  useEffect(() => {
    subscribeRouter(routerId);
    const socket = getSocket();

    const handleUpdate = (update) => {
      if (update.routerId !== routerId) return;

      setData((prev) =>
        prev
          ? {
              ...prev,
              cpu: { ...prev.cpu, load: update.cpu || 0 },
              memory: {
                ...prev.memory,
                used: update.memoryUsed,
                total: update.memoryTotal,
              },
              pppActiveCount: update.pppActiveCount,
              uptime: update.uptime,
            }
          : prev,
      );
    };

    socket?.on("router:update", handleUpdate);

    return () => {
      socket?.off("router:update", handleUpdate);
      unsubscribeRouter(routerId);
    };
  }, [routerId]);

  if (loading) {
    return <DashboardLoadingScreen />;
  }

  if (!data) {
    return (
      <div className="text-center py-20 text-slate-500">
        <p>Failed to load dashboard data.</p>
        <button onClick={() => fetchDashboard()} className="btn-primary mt-4">
          Retry
        </button>
      </div>
    );
  }

  const memPct = data.memory?.total
    ? Math.round((data.memory.used / data.memory.total) * 100)
    : 0;

  const clock = formatSystemClock(extra.systemClock);

  return (
    <div className="animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title mb-0">
              {data.identity || "Router Dashboard"}
            </h1>

            <RouterStatusBadge data={data} />
          </div>

          <p className="text-sm text-slate-500 mt-2">
            {data.model || "Unknown model"} · ROS {data.rosVersion || "Unknown"}
          </p>

          {data.error && (
            <p className="text-xs text-red-300 mt-1 max-w-2xl">
              {data.error}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`hidden sm:flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
              getRouterStatus(data).status === "online"
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
                : "bg-red-500/10 border-red-500/20 text-red-300"
            }`}
          >
            <Router className="w-4 h-4" />
            <span>{getRouterStatus(data).description}</span>
          </div>

          <button
            type="button"
            onClick={() => fetchDashboard(true, true)}
            disabled={refreshing}
            className="btn-icon"
            title="Refresh dashboard"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={Cpu}
          label="CPU Load"
          value={`${data.cpu?.load || 0}%`}
          sub={`${data.cpu?.count || 1} core(s) @ ${data.cpu?.frequency || "N/A"}`}
          color="blue"
          percent={data.cpu?.load || 0}
        />

        <StatCard
          icon={Activity}
          label="RAM Usage"
          value={`${memPct}%`}
          sub={`${formatBytes(data.memory?.used || 0)} / ${formatBytes(data.memory?.total || 0)}`}
          color="purple"
          percent={memPct}
        />

        <StatCard
          icon={Clock}
          label="Uptime"
          value={formatUptime(data.uptimeSeconds)}
          sub={data.uptime}
          color="amber"
        />

        <StatCard
          icon={Users}
          label="PPP Active"
          value={data.pppActiveCount || 0}
          sub="Click to open PPP users"
          color="green"
          onClick={() => navigate(`/routers/${routerId}/ppp`)}
        />

        <ActiveRoutesCard routes={extra.activeRoutes} />

        <StatCard
          icon={CalendarClock}
          label="System Time"
          value={clock.time}
          sub={
            <span className="block">
              <span className="block">
                {clock.date}
                {clock.zone ? ` · ${clock.zone}` : ""}
              </span>

              <span className="block mt-4 text-cyan-400 font-mono">
                NTP: {extra.ntpServers?.length ? extra.ntpServers[0] : "—"}
              </span>

              {extra.ntpServers?.slice(1).map((server, index) => (
                <span
                  key={index}
                  className="block mt-1 text-cyan-400 font-mono"
                >
                  {server}
                </span>
              ))}
            </span>
          }
          color="amber"
        />

        {data.health?.temperature && (
          <StatCard
            icon={Thermometer}
            label="Temperature"
            value={`${data.health.temperature}°C`}
            color={parseInt(data.health.temperature, 10) > 70 ? "red" : "amber"}
          />
        )}

        {data.health?.voltage && (
          <StatCard
            icon={Zap}
            label="Voltage"
            value={`${data.health.voltage}V`}
            color="green"
          />
        )}

        <PingReportCard ping={extra.ping} />
      </div>
    </div>
  );
}
