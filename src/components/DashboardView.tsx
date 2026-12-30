import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import type {
  AccessLog,
  Anomaly,
  DailyTrendPoint,
  HostEmployee,
  NavTab,
  Visit,
  Visitor,
  WatchlistEntry,
  Zone,
} from "../types";
import { CAMPUS_LOBBY_HERO, MODEL_EVALUATION } from "../data/seedData";
import { formatShortTime } from "../utils/biometrics";
import { Avatar } from "./Avatar";

interface DashboardViewProps {
  visitors: Visitor[];
  hosts: HostEmployee[];
  zones: Zone[];
  visits: Visit[];
  accessLogs: AccessLog[];
  anomalies: Anomaly[];
  watchlist: WatchlistEntry[];
  dailyTrends: DailyTrendPoint[];
  onNavigate: (tab: NavTab) => void;
  dailyBriefingText: string;
  onGenerateDailyBriefing: () => Promise<void>;
}

export function DashboardView({
  visitors,
  hosts,
  zones,
  visits,
  accessLogs,
  anomalies,
  watchlist,
  dailyTrends,
  onNavigate,
  dailyBriefingText,
  onGenerateDailyBriefing,
}: DashboardViewProps) {
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const activeOnSite = visits.filter(
    (v) => v.status === "CHECKED_IN" || v.status === "IN_PREMISES"
  );
  const openAnomalies = anomalies.filter((a) => a.status !== "Resolved");
  const deniedToday = accessLogs.filter((l) => l.result === "Denied").length;
  const watchlistHitsTotal = watchlist.reduce((sum, w) => sum + w.hitsCount, 0);
  const checkInReductionPct = Math.round(
    ((MODEL_EVALUATION.checkInManualSec - MODEL_EVALUATION.checkInBiometricSec) /
      MODEL_EVALUATION.checkInManualSec) *
      100
  );

  const todayVolume = dailyTrends[dailyTrends.length - 1]?.visitors ?? 0;
  const prevVolume = dailyTrends[dailyTrends.length - 2]?.visitors ?? 1;
  const volumeDeltaPct = Math.round(((todayVolume - prevVolume) / prevVolume) * 100);

  const handleBriefClick = async () => {
    setBriefError(null);
    setLoadingBrief(true);
    try {
      await onGenerateDailyBriefing();
    } catch (e) {
      setBriefError(e instanceof Error ? e.message : "Failed to generate briefing.");
    } finally {
      setLoadingBrief(false);
    }
  };

  const visitorById = (id: string) => visitors.find((v) => v.id === id);
  const hostById = (id: string) => hosts.find((h) => h.id === id);
  const zoneById = (id: string) => zones.find((z) => z.id === id);

  return (
    <div className="space-y-6">
      {/* Compact Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Enterprise Campus Security · {zones.length} Monitored Zones
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 text-balance">
              Biometric visitor lifecycle and zone access operations
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-xl leading-relaxed">
              Pre-registration QR verification, live liveness screening, watchlist
              matching, and anomaly detection unified into one workspace. Average
              check-in time is down {checkInReductionPct}% from the manual desk baseline.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate("checkin")}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch Kiosk Check-In
            </button>
            <button
              onClick={() => onNavigate("prereg")}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Pre-Registration
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-xl border border-slate-200 min-h-[200px] bg-slate-900">
          <img
            src={CAMPUS_LOBBY_HERO}
            alt="Campus main lobby reception and biometric turnstiles"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex flex-col justify-end p-5">
            <p className="text-xs text-slate-200 font-medium">
              Main Atrium Turnstiles · Building A
            </p>
            <p className="text-lg font-semibold text-white tabular-nums mt-0.5">
              {activeOnSite.length} visitors currently on premises
            </p>
          </div>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Visitors Today</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {todayVolume}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {volumeDeltaPct >= 0 ? `+${volumeDeltaPct}%` : `${volumeDeltaPct}%`} vs yesterday
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Avg Check-In</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {MODEL_EVALUATION.checkInBiometricSec}s
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium tabular-nums">
            -{checkInReductionPct}% vs 145s manual
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Open Anomalies</p>
          <p className="mt-1.5 text-2xl font-semibold text-amber-700 tabular-nums font-mono">
            {openAnomalies.length}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {anomalies.filter((a) => a.severity === "Critical").length} critical severity
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Watchlist Hits (30d)</p>
          <p className="mt-1.5 text-2xl font-semibold text-red-700 tabular-nums font-mono">
            {watchlistHitsTotal}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            0 unauthorized entries
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 md:col-span-1">
          <p className="text-xs font-medium text-slate-500">Denied Access Events</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums font-mono">
            {deniedToday}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            100% policy enforcement
          </p>
        </div>
      </div>

      {/* Main Chart + AI Daily Security Briefing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                30-Day Visitor Volume & Denials
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daily check-ins paired against blocked zone access attempts
              </p>
            </div>
            <button
              onClick={() => onNavigate("analytics")}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full Analytics <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrends} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="volFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="denFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B91C1C" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#B91C1C" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickLine={false}
                  axisLine={{ stroke: "#E2E8F0" }}
                  interval={4}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: "1px solid #E2E8F0",
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="visitors"
                  name="Visitors"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#volFill)"
                />
                <Area
                  type="monotone"
                  dataKey="denied"
                  name="Denied Events"
                  stroke="#B91C1C"
                  strokeWidth={1.75}
                  fill="url(#denFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Daily Security Briefing
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Executive synthesis from live logs and anomalies
              </p>
            </div>
            <button
              onClick={handleBriefClick}
              disabled={loadingBrief}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loadingBrief ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {dailyBriefingText ? "Regenerate" : "Generate Briefing"}
            </button>
          </div>

          <div className="flex-1 bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-y-auto max-h-[260px]">
            {briefError ? (
              <p className="text-xs text-red-700 leading-relaxed">{briefError}</p>
            ) : loadingBrief ? (
              <div className="space-y-2.5 animate-pulse">
                <div className="h-3 bg-slate-200 rounded w-3/4" />
                <div className="h-3 bg-slate-200 rounded w-full" />
                <div className="h-3 bg-slate-200 rounded w-5/6" />
                <div className="h-3 bg-slate-200 rounded w-2/3" />
                <div className="h-3 bg-slate-200 rounded w-full" />
              </div>
            ) : dailyBriefingText ? (
              <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {dailyBriefingText}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-6">
                <ShieldAlert className="w-6 h-6 text-slate-400 mb-2" />
                <p className="text-xs text-slate-600 max-w-xs">
                  Generate a 300-word shift briefing citing today's top hosts, anomalies,
                  watchlist alerts, and 3 recommended actions.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Two-Column Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h3 className="text-base font-semibold text-slate-900">
              Currently In Premises
            </h3>
            <button
              onClick={() => onNavigate("checkout")}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Check-Out
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 font-medium">Visitor</th>
                  <th className="py-2 font-medium">Host & Purpose</th>
                  <th className="py-2 font-medium">Zone</th>
                  <th className="py-2 font-medium text-right">Checked In</th>
                  <th className="py-2 font-medium text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeOnSite.slice(0, 6).map((visit) => {
                  const v = visitorById(visit.visitorId);
                  const h = hostById(visit.hostId);
                  const z = zoneById(visit.targetZoneId);
                  return (
                    <tr key={visit.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={v?.name ?? "Visitor"} photoPath={v?.photoPath} size="sm" />
                          <div>
                            <p className="font-medium text-slate-900 text-xs">{v?.name}</p>
                            <p className="text-[11px] text-slate-500">{v?.company}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="text-xs text-slate-800">{h?.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {visit.purpose} · {visit.badgeId}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-700">{z?.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-600">
                        {formatShortTime(visit.actualCheckin)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-mono tabular-nums text-xs font-medium ${
                          visit.riskScore >= 0.6
                            ? "text-red-700"
                            : visit.riskScore >= 0.38
                            ? "text-amber-700"
                            : "text-emerald-700"
                        }`}
                      >
                        {visit.riskScore.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
                {activeOnSite.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      No active visitors on premises. Check in a visitor via the Kiosk.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h3 className="text-base font-semibold text-slate-900">
              Recent Priority Anomalies
            </h3>
            <button
              onClick={() => onNavigate("anomalies")}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Review All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {openAnomalies.slice(0, 4).map((a) => (
              <div key={a.id} className="py-3 first:pt-1 last:pb-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">{a.type}</span>
                  <span
                    className={`font-medium ${
                      a.severity === "Critical"
                        ? "text-red-700"
                        : a.severity === "High"
                        ? "text-amber-700"
                        : "text-slate-600"
                    }`}
                  >
                    {a.severity} · {a.combinedScore.toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.description}</p>
                <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                  {a.visitorName} · {a.zoneName} · {formatShortTime(a.timestamp)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
