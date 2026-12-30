import { useState } from "react";
import { Download, Loader2, Plus, Search, ShieldAlert } from "lucide-react";
import type {
  AccessLog,
  Anomaly,
  SecurityLevel,
  VisitPurpose,
  WatchlistEntry,
  Zone,
  ZonePermission,
} from "../types";
import {
  exportToCsv,
  formatShortDateTime,
  generateEmbedding,
  matchWatchlist,
} from "../utils/biometrics";
import { Avatar } from "./Avatar";

/* ===================== ACCESS LOGS ===================== */
interface AccessLogsViewProps {
  logs: AccessLog[];
}

export function AccessLogsView({ logs }: AccessLogsViewProps) {
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"All" | "Granted" | "Denied">("All");
  const [methodFilter, setMethodFilter] = useState<"All" | "Face" | "Badge" | "Manual">("All");

  const filtered = logs.filter((l) => {
    const matchText =
      l.visitorName.toLowerCase().includes(query.toLowerCase()) ||
      l.zoneName.toLowerCase().includes(query.toLowerCase()) ||
      l.reason.toLowerCase().includes(query.toLowerCase()) ||
      (l.badgeId ?? "").toLowerCase().includes(query.toLowerCase());
    const matchResult = resultFilter === "All" || l.result === resultFilter;
    const matchMethod = methodFilter === "All" || l.method === matchMethodOr(l.method, methodFilter);
    return matchText && matchResult && matchMethod;
  });

  function matchMethodOr(a: string, b: string) {
    return a === b ? b : "";
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Zone Access Logs</h2>
          <p className="text-xs text-slate-500">
            Showing {filtered.length} events (campus event ledger scale: 100,000 events)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search visitor, zone, badge…"
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value as "All" | "Granted" | "Denied")}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="All">All Results</option>
            <option value="Granted">Granted</option>
            <option value="Denied">Denied</option>
          </select>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as "All" | "Face" | "Badge" | "Manual")}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="All">All Methods</option>
            <option value="Face">Face</option>
            <option value="Badge">Badge</option>
            <option value="Manual">Manual</option>
          </select>
          <button
            onClick={() =>
              exportToCsv(
                "access_logs.csv",
                filtered.map((l) => ({
                  log_id: l.id,
                  timestamp: l.timestamp,
                  visitor: l.visitorName,
                  badge_id: l.badgeId ?? "",
                  zone: l.zoneName,
                  security_level: l.securityLevel,
                  direction: l.direction,
                  method: l.method,
                  result: l.result,
                  reason: l.reason,
                }))
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="py-2 font-medium">Timestamp</th>
              <th className="py-2 font-medium">Visitor &amp; Badge</th>
              <th className="py-2 font-medium">Zone</th>
              <th className="py-2 font-medium">Dir / Method</th>
              <th className="py-2 font-medium">Result</th>
              <th className="py-2 font-medium">Policy Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.slice(0, 50).map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className="py-2 pr-3 font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                  {formatShortDateTime(l.timestamp)}
                </td>
                <td className="py-2 pr-3 text-xs">
                  <span className="font-medium text-slate-900">{l.visitorName}</span>
                  <span className="text-slate-400 font-mono"> · {l.badgeId ?? "—"}</span>
                </td>
                <td className="py-2 pr-3 text-xs text-slate-700">
                  {l.zoneName} <span className="text-slate-400">({l.securityLevel})</span>
                </td>
                <td className="py-2 pr-3 text-xs font-mono text-slate-600">
                  {l.direction} · {l.method}
                </td>
                <td
                  className={`py-2 pr-3 text-xs font-semibold ${
                    l.result === "Denied" ? "text-red-700" : "text-emerald-700"
                  }`}
                >
                  {l.result}
                </td>
                <td className="py-2 text-xs text-slate-600 max-w-[260px] truncate">{l.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ===================== WATCHLIST ===================== */
interface WatchlistViewProps {
  watchlist: WatchlistEntry[];
  onAddEntry: (payload: { name: string; alias: string; reason: string; severity: "High" | "Critical" }) => void;
}

export function WatchlistView({ watchlist, onAddEntry }: WatchlistViewProps) {
  const [name, setName] = useState("");
  const [alias, setAlias] = useState("");
  const [reason, setReason] = useState("");
  const [severity, setSeverity] = useState<"High" | "Critical">("High");

  const [testQuery, setTestQuery] = useState("Viktor Kovacs");
  const testResult = matchWatchlist(
    testQuery,
    generateEmbedding(testQuery),
    watchlist
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !reason.trim()) return;
    onAddEntry({ name: name.trim(), alias: alias.trim(), reason: reason.trim(), severity });
    setName("");
    setAlias("");
    setReason("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-lg font-semibold text-slate-900">Restricted Watchlist</h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Blocked automatically if embedding cosine ≥ 0.65 OR Levenshtein name similarity ≥ 0.85
        </p>

        <div className="divide-y divide-slate-100">
          {watchlist.map((entry) => (
            <div key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={entry.name} photoPath={entry.photoPath} size="md" tone="crimson" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {entry.name}{" "}
                    {entry.alias && (
                      <span className="text-xs font-normal text-slate-500">({entry.alias})</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{entry.reason}</p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {entry.id} · Added {entry.addedDate} by {entry.addedBy} · {entry.embeddingHash.slice(0, 19)}…
                  </p>
                </div>
              </div>
              <div className="text-right text-xs shrink-0">
                <p className="font-semibold text-red-700">{entry.severity}</p>
                <p className="font-mono tabular-nums text-slate-500">{entry.hitsCount} hits</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-4 space-y-5">
        {/* Live Fuzzy Matcher Tester */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900">Fuzzy Match Tester</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">
            Test Levenshtein name matching against active watchlist records
          </p>
          <input
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Type visitor name or alias…"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg mb-3"
          />
          <div
            className={`p-3 rounded-lg border text-xs ${
              testResult.matched
                ? "bg-red-50 border-red-200 text-red-900"
                : "bg-emerald-50 border-emerald-200 text-emerald-900"
            }`}
          >
            <p className="font-semibold">
              {testResult.matched
                ? `BLOCKED — Matched ${testResult.entry?.name}`
                : "CLEAR — No watchlist match"}
            </p>
            <p className="font-mono tabular-nums mt-1 text-[11px]">
              Name sim: {testResult.nameSimilarity.toFixed(3)} · Emb sim: {testResult.embeddingSimilarity.toFixed(3)}
            </p>
          </div>
        </div>

        {/* Add Entry Form */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Add Watchlist Entry</h3>
          <form onSubmit={handleAdd} className="space-y-3 text-xs">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <input
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="Known alias (optional)"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Security justification / incident reference"
              rows={3}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as "High" | "Critical")}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="High">High Severity</option>
              <option value="Critical">Critical Severity</option>
            </select>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add to Watchlist
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ===================== ZONES MATRIX ===================== */
interface ZonesMatrixViewProps {
  zones: Zone[];
  matrix: Record<string, ZonePermission>;
  canEdit: boolean;
  onToggleMatrixCell: (purpose: VisitPurpose, level: SecurityLevel) => void;
}

const PURPOSES: VisitPurpose[] = ["Meeting", "Interview", "Contractor", "Delivery", "Event"];
const LEVELS: SecurityLevel[] = ["Low", "Med", "High", "Critical"];

export function ZonesMatrixView({ zones, matrix, canEdit, onToggleMatrixCell }: ZonesMatrixViewProps) {
  const [buildingFilter, setBuildingFilter] = useState("All");
  const buildings = ["All", ...Array.from(new Set(zones.map((z) => z.building)))];

  const filteredZones = zones.filter(
    (z) => buildingFilter === "All" || z.building === buildingFilter
  );

  const labelForPerm = (p: ZonePermission) =>
    p === "allow" ? "Allow" : p === "requires_escort" ? "Escort Req." : "Deny";

  const styleForPerm = (p: ZonePermission) =>
    p === "allow"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : p === "requires_escort"
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : "bg-red-50 text-red-800 border-red-200";

  return (
    <div className="space-y-5">
      {/* Access Control Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Zone Access Control Matrix
            </h2>
            <p className="text-xs text-slate-500">
              {canEdit
                ? "Click any cell to cycle Allow → Escort Req. → Deny"
                : "Read-only view for your role (Admin or Security can edit policies)"}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="text-emerald-700 font-medium">Allow</span>
            <span className="text-amber-700 font-medium">Escort Required</span>
            <span className="text-red-700 font-medium">Deny</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-separate border-spacing-2">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="text-left font-medium px-2">Visit Purpose</th>
                {LEVELS.map((l) => (
                  <th key={l} className="text-center font-medium px-2">
                    {l} Security Zones
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PURPOSES.map((purpose) => (
                <tr key={purpose}>
                  <td className="font-medium text-xs text-slate-900 px-2 whitespace-nowrap">
                    {purpose}
                  </td>
                  {LEVELS.map((level) => {
                    const perm = matrix[`${purpose}::${level}`] ?? "deny";
                    return (
                      <td key={level}>
                        <button
                          onClick={() => canEdit && onToggleMatrixCell(purpose, level)}
                          disabled={!canEdit}
                          className={`w-full py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors ${styleForPerm(
                            perm
                          )} ${canEdit ? "cursor-pointer hover:opacity-85" : "cursor-default"}`}
                        >
                          {labelForPerm(perm)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 30 Campus Zones Directory */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              All Campus Zones ({filteredZones.length})
            </h3>
            <p className="text-xs text-slate-500">
              Live occupancy and 30-day denial counts across all 30 monitored zones
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {buildings.map((b) => (
              <button
                key={b}
                onClick={() => setBuildingFilter(b)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  buildingFilter === b
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredZones.map((z) => {
            const occPct = Math.min(100, Math.round((z.activeOccupancy / z.capacity) * 100));
            return (
              <div key={z.id} className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/40">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{z.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {z.id} · {z.building} F{z.floor} · {z.type}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      z.securityLevel === "Critical"
                        ? "text-red-700"
                        : z.securityLevel === "High"
                        ? "text-amber-700"
                        : "text-slate-600"
                    }`}
                  >
                    {z.securityLevel}
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      occPct > 80 ? "bg-amber-600" : "bg-blue-700"
                    }`}
                    style={{ width: `${occPct}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                  <span>
                    {z.activeOccupancy}/{z.capacity} occ
                  </span>
                  <span className={z.deniedCount30d >= 10 ? "text-red-700 font-medium" : ""}>
                    {z.deniedCount30d} denied (30d)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ===================== ANOMALIES ===================== */
interface AnomaliesViewProps {
  anomalies: Anomaly[];
  onUpdateStatus: (id: string, status: Anomaly["status"]) => void;
  onExplainAnomaly: (anomaly: Anomaly) => Promise<void>;
}

export function AnomaliesView({
  anomalies,
  onUpdateStatus,
  onExplainAnomaly,
}: AnomaliesViewProps) {
  const [filter, setFilter] = useState<"All" | "Open" | "Investigating" | "Resolved">("All");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = anomalies.filter((a) => filter === "All" || a.status === filter);

  const handleExplain = async (a: Anomaly) => {
    setErrorMsg(null);
    setLoadingId(a.id);
    try {
      await onExplainAnomaly(a);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to generate anomaly explanation.");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Access Anomalies</h2>
          <p className="text-xs text-slate-500">
            Two-layer detection: max(8 rule-based checks, IsolationForest score) · Precision 0.81
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(["All", "Open", "Investigating", "Resolved"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                filter === s
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <p className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      <div className="space-y-3">
        {filtered.map((a) => (
          <div key={a.id} className="border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-mono text-slate-500">{a.id}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-sm font-semibold text-slate-900">{a.type}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span
                    className={`font-semibold ${
                      a.severity === "Critical"
                        ? "text-red-700"
                        : a.severity === "High"
                        ? "text-amber-700"
                        : "text-slate-600"
                    }`}
                  >
                    {a.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-700 mt-1.5">{a.description}</p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                  {a.visitorName} ({a.company}) · {a.zoneName} · {formatShortDateTime(a.timestamp)} · Score{" "}
                  <strong className="text-slate-800">{a.combinedScore.toFixed(2)}</strong> (Rule {a.ruleScore.toFixed(2)} / IF {a.iforestScore.toFixed(2)})
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => handleExplain(a)}
                  disabled={loadingId === a.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {loadingId === a.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  {a.aiExplanation ? "Re-Analyze" : "Explain with AI"}
                </button>
                <select
                  value={a.status}
                  onChange={(e) => onUpdateStatus(a.id, e.target.value as Anomaly["status"])}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Open">Open</option>
                  <option value="Investigating">Investigating</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </div>

            {a.aiExplanation && (
              <div className="mt-3 pt-3 border-t border-slate-100 bg-slate-50 rounded-lg p-3">
                <p className="text-[11px] font-semibold text-slate-600 mb-1">
                  Analyst Briefing (3-line summary)
                </p>
                <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                  {a.aiExplanation}
                </p>
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-10 text-center text-xs text-slate-500">
            No anomalies match this status filter.
          </p>
        )}
      </div>
    </div>
  );
}
