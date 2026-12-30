import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Download,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  AuditLogEntry,
  DailyTrendPoint,
  GenAiLogEntry,
  HostEmployee,
  PrivacySettings,
  Visit,
  Zone,
} from "../types";
import {
  DATASET_SCALE_SUMMARY,
  MODEL_EVALUATION,
  PEAK_HOURS_DATA,
} from "../data/seedData";
import {
  exportToCsv,
  formatShortDateTime,
  simulateWhatIf,
  type WhatIfInput,
} from "../utils/biometrics";
import { downloadReportPdf } from "../utils/pdfExport";

/* ===================== ANALYTICS ===================== */
interface AnalyticsViewProps {
  visits: Visit[];
  hosts: HostEmployee[];
  zones: Zone[];
  dailyTrends: DailyTrendPoint[];
}

export function AnalyticsView({ visits, hosts, zones }: AnalyticsViewProps) {
  const purposeCounts = ["Meeting", "Interview", "Contractor", "Delivery", "Event"].map((p) => ({
    purpose: p,
    count: visits.filter((v) => v.purpose === p).length,
  }));

  const topDeniedZones = [...zones]
    .sort((a, b) => b.deniedCount30d - a.deniedCount30d)
    .slice(0, 7)
    .map((z) => ({
      zone: z.name.length > 20 ? z.name.slice(0, 20) + "…" : z.name,
      denied: z.deniedCount30d,
    }));

  const topHosts = [...hosts]
    .sort((a, b) => b.totalVisitsHosted - a.totalVisitsHosted)
    .slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Evaluation Target KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Face Accuracy (200)</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700">
            {MODEL_EVALUATION.faceRecognitionAccuracy}%
          </p>
          <p className="text-[11px] text-slate-400">Target ≥ 95%</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Liveness Accuracy</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700">
            {MODEL_EVALUATION.livenessAccuracy}%
          </p>
          <p className="text-[11px] text-slate-400">Target ≥ 90%</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Anomaly Precision</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700">
            {MODEL_EVALUATION.anomalyPrecision.toFixed(2)}
          </p>
          <p className="text-[11px] text-slate-400">Target ≥ 0.75</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">XGBoost ROC-AUC</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-blue-700">
            {MODEL_EVALUATION.riskClassifierRocAuc.toFixed(3)}
          </p>
          <p className="text-[11px] text-slate-400">Target ≥ 0.85</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">XGBoost PR-AUC</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-blue-700">
            {MODEL_EVALUATION.riskClassifierPrAuc.toFixed(3)}
          </p>
          <p className="text-[11px] text-slate-400">Target ≥ 0.70</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] text-slate-500">Satisfaction Lift</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {MODEL_EVALUATION.visitorSatisfactionBefore}→{MODEL_EVALUATION.visitorSatisfactionAfter}
          </p>
          <p className="text-[11px] text-slate-400">Out of 5.0 (synth)</p>
        </div>
      </div>

      {/* Peak Hours + Denied Zones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900">Peak Arrival Hours</h3>
          <p className="text-xs text-slate-500 mb-3">Average weekday check-in traffic by hour</p>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={PEAK_HOURS_DATA} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "#64748B" }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#64748B" }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #E2E8F0" }} />
                <Bar dataKey="arrivals" name="Arrivals" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900">Zone Denial Hotspots (30d)</h3>
          <p className="text-xs text-slate-500 mb-3">Zones with highest blocked entry attempts</p>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topDeniedZones}
                layout="vertical"
                margin={{ top: 5, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: "#64748B" }} tickLine={false} />
                <YAxis
                  dataKey="zone"
                  type="category"
                  width={130}
                  tick={{ fontSize: 10, fill: "#334155" }}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #E2E8F0" }} />
                <Bar dataKey="denied" name="Denied Events" fill="#B91C1C" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ROC & PR Curves */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900">
            Risk Classifier ROC Curve (AUC 0.912)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Chronological train/test split preventing future incident leakage
          </p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={MODEL_EVALUATION.rocCurve} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="fpr" tick={{ fontSize: 10, fill: "#64748B" }} label={{ value: "FPR", position: "insideBottomRight", offset: -2, fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10, fill: "#64748B" }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Line type="monotone" dataKey="tpr" name="TPR" stroke="#1D4ED8" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900">
            Precision-Recall Curve (PR-AUC 0.784)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Evaluated on rare imbalanced security incident labels
          </p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={MODEL_EVALUATION.prCurve} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="recall" tick={{ fontSize: 10, fill: "#64748B" }} label={{ value: "Recall", position: "insideBottomRight", offset: -2, fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10, fill: "#64748B" }} domain={[0, 1]} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Line type="monotone" dataKey="precision" name="Precision" stroke="#15803D" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom: Purposes, Top Hosts, Rubric Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Visits by Purpose</h3>
          <div className="space-y-2.5 text-xs">
            {purposeCounts.map((p) => (
              <div key={p.purpose} className="flex items-center justify-between">
                <span className="text-slate-700">{p.purpose}</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">{p.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Top Hosts (Volume)</h3>
          <div className="space-y-2 text-xs">
            {topHosts.map((h) => (
              <div key={h.id} className="flex items-center justify-between">
                <span className="text-slate-700 truncate pr-2">{h.name}</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {h.totalVisitsHosted}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">AI Output Quality Rubric</h3>
          <div className="space-y-2 text-xs">
            {MODEL_EVALUATION.rubrics.map((r) => (
              <div key={r.name} className="flex items-center justify-between">
                <span className="text-slate-700">{r.name}</span>
                <span className="font-mono tabular-nums text-emerald-700 font-medium">
                  {r.score.toFixed(1)} / 5.0
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ===================== REPORTS ===================== */
interface ReportsViewProps {
  dailyBriefingText: string;
  monthlyNarrativeText: string;
  auditLogs: AuditLogEntry[];
  genAiLogs: GenAiLogEntry[];
  onGenerateDaily: () => Promise<void>;
  onGenerateMonthly: () => Promise<void>;
}

export function ReportsView({
  dailyBriefingText,
  monthlyNarrativeText,
  auditLogs,
  genAiLogs,
  onGenerateDaily,
  onGenerateMonthly,
}: ReportsViewProps) {
  const [loadingDaily, setLoadingDaily] = useState(false);
  const [loadingMonthly, setLoadingMonthly] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const runDaily = async () => {
    setErr(null);
    setLoadingDaily(true);
    try {
      await onGenerateDaily();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to generate daily briefing.");
    } finally {
      setLoadingDaily(false);
    }
  };

  const runMonthly = async () => {
    setErr(null);
    setLoadingMonthly(true);
    try {
      await onGenerateMonthly();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to generate monthly narrative.");
    } finally {
      setLoadingMonthly(false);
    }
  };

  return (
    <div className="space-y-5">
      {err && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {err}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Daily Briefing Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Daily Security Briefing (300 words)
              </h2>
              <p className="text-xs text-slate-500">
                Shift summary citing specific visitors, zones, and 3 actions
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={runDaily}
                disabled={loadingDaily}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {loadingDaily ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Generate
              </button>
              <button
                onClick={() =>
                  dailyBriefingText &&
                  downloadReportPdf(
                    "Daily Security Briefing",
                    "Campus Visitor & Access Operations Summary",
                    dailyBriefingText,
                    "daily_security_briefing.pdf"
                  )
                }
                disabled={!dailyBriefingText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </div>

          <div className="flex-1 bg-slate-50 border border-slate-200 rounded-lg p-4 min-h-[240px] max-h-[340px] overflow-y-auto">
            {dailyBriefingText ? (
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {dailyBriefingText}
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                Click "Generate" to compose today's executive daily security briefing and enable PDF export.
              </p>
            )}
          </div>
        </div>

        {/* Monthly Narrative Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Monthly Analytics Narrative (500 words)
              </h2>
              <p className="text-xs text-slate-500">
                Executive trend analysis, incident posture &amp; strategic roadmap
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={runMonthly}
                disabled={loadingMonthly}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {loadingMonthly ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Generate
              </button>
              <button
                onClick={() =>
                  monthlyNarrativeText &&
                  downloadReportPdf(
                    "Monthly Security Analytics Narrative",
                    "30-Day Executive Trend & Risk Posture Report",
                    monthlyNarrativeText,
                    "monthly_security_narrative.pdf"
                  )
                }
                disabled={!monthlyNarrativeText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </div>

          <div className="flex-1 bg-slate-50 border border-slate-200 rounded-lg p-4 min-h-[240px] max-h-[340px] overflow-y-auto">
            {monthlyNarrativeText ? (
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {monthlyNarrativeText}
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                Click "Generate" to compose the 500-word monthly analytics narrative for leadership review.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Audit & GenAI Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Audit Log Ledger</h3>
              <p className="text-xs text-slate-500">{auditLogs.length} lifecycle, privacy &amp; security events</p>
            </div>
            <button
              onClick={() =>
                exportToCsv(
                  "audit_log.csv",
                  auditLogs.map((a) => ({ ...a }))
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> audit_log.csv
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900">{log.action}</span>
                  <span className="font-mono text-[11px] text-slate-400">{formatShortDateTime(log.timestamp)}</span>
                </div>
                <p className="text-slate-600 mt-0.5">{log.detail}</p>
                <p className="text-[11px] text-slate-400">{log.actor} · {log.category}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">GenAI Output Log</h3>
              <p className="text-xs text-slate-500">{genAiLogs.length} generated drafts &amp; briefings logged</p>
            </div>
            <button
              onClick={() =>
                exportToCsv(
                  "genai_log.csv",
                  genAiLogs.map((g) => ({
                    id: g.id,
                    timestamp: g.timestamp,
                    type: g.type,
                    subject: g.subject,
                    word_count: g.wordCount,
                    model: g.model,
                    output: g.output,
                  }))
                )
              }
              disabled={genAiLogs.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> genai_log.csv
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto text-xs">
            {genAiLogs.map((g) => (
              <div key={g.id} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900 font-mono">{g.type}</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {g.wordCount}w · {formatShortDateTime(g.timestamp)}
                  </span>
                </div>
                <p className="text-slate-600 mt-0.5 truncate">{g.subject}</p>
              </div>
            ))}
            {genAiLogs.length === 0 && (
              <p className="py-8 text-center text-slate-400">
                Generated host messages, briefs, explanations, and reports will appear here.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Dataset Scale Schema Reference */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-2">
          Enterprise Dataset Schema Summary
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono tabular-nums text-slate-700">
          <div>visitors.csv: {DATASET_SCALE_SUMMARY.visitorsCsvCount.toLocaleString()}</div>
          <div>hosts.csv: {DATASET_SCALE_SUMMARY.hostsCsvCount.toLocaleString()}</div>
          <div>visits.csv: {DATASET_SCALE_SUMMARY.visitsCsvCount.toLocaleString()}</div>
          <div>zones.csv: {DATASET_SCALE_SUMMARY.zonesCsvCount}</div>
          <div>access_logs.csv: {DATASET_SCALE_SUMMARY.accessLogsCsvCount.toLocaleString()}</div>
          <div>watchlist.csv: {DATASET_SCALE_SUMMARY.watchlistCsvCount}</div>
        </div>
      </div>
    </div>
  );
}

/* ===================== ADMIN (WHAT-IF + PRIVACY + RBAC) ===================== */
interface AdminViewProps {
  privacy: PrivacySettings;
  expiredVisitorCount: number;
  onUpdatePrivacy: (patch: Partial<PrivacySettings>) => void;
  onRunPurge: () => void;
  onRetrainModel: () => void;
  onExplainWhatIf: (
    scenario: WhatIfInput,
    baseline: ReturnType<typeof simulateWhatIf>["baseline"],
    projected: ReturnType<typeof simulateWhatIf>["projected"]
  ) => Promise<string>;
}

export function AdminView({
  privacy,
  expiredVisitorCount,
  onUpdatePrivacy,
  onRunPurge,
  onRetrainModel,
  onExplainWhatIf,
}: AdminViewProps) {
  const [scenario, setScenario] = useState<WhatIfInput>({
    volumeDeltaPct: 35,
    strictness: "strict",
    zonePosture: "restricted",
    preRegRequired: true,
  });
  const [whatIfText, setWhatIfText] = useState("");
  const [loadingWhatIf, setLoadingWhatIf] = useState(false);
  const [whatIfError, setWhatIfError] = useState<string | null>(null);
  const [retrainedMsg, setRetrainedMsg] = useState<string | null>(null);

  const { baseline, projected } = simulateWhatIf(scenario);

  const chartData = [
    { metric: "Check-In (s)", Baseline: baseline.checkInSec, Projected: projected.checkInSec },
    { metric: "Denied (%)", Baseline: baseline.deniedRate, Projected: projected.deniedRate },
    { metric: "Anomaly (%)", Baseline: baseline.anomalyRate, Projected: projected.anomalyRate },
    { metric: "Coverage (%)", Baseline: baseline.coveragePct, Projected: projected.coveragePct },
  ];

  const handleExplain = async () => {
    setWhatIfError(null);
    setLoadingWhatIf(true);
    try {
      const text = await onExplainWhatIf(scenario, baseline, projected);
      setWhatIfText(text);
    } catch (e) {
      setWhatIfError(e instanceof Error ? e.message : "Failed to explain scenario.");
    } finally {
      setLoadingWhatIf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* What-If Simulator */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">What-If Scenario Simulator</h2>
            <p className="text-xs text-slate-500">
              Stress-test lobby capacity, denial rates, and security coverage before policy rollout
            </p>
          </div>
          <button
            onClick={handleExplain}
            disabled={loadingWhatIf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {loadingWhatIf && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Explain Scenario with AI
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4 text-xs">
            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Visitor Volume Change</span>
                <span className="font-mono tabular-nums text-blue-700">
                  {scenario.volumeDeltaPct > 0 ? `+${scenario.volumeDeltaPct}%` : `${scenario.volumeDeltaPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-50}
                max={150}
                step={5}
                value={scenario.volumeDeltaPct}
                onChange={(e) =>
                  setScenario((s) => ({ ...s, volumeDeltaPct: Number(e.target.value) }))
                }
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <p className="font-medium text-slate-700 mb-1.5">Security Strictness</p>
              <div className="grid grid-cols-3 gap-2">
                {(["lax", "normal", "strict"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setScenario((s) => ({ ...s, strictness: lvl }))}
                    className={`py-2 rounded-lg border capitalize cursor-pointer ${
                      scenario.strictness === lvl
                        ? "bg-slate-900 text-white border-slate-900 font-medium"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-medium text-slate-700 mb-1.5">Zone Permission Posture</p>
              <div className="grid grid-cols-3 gap-2">
                {(["open", "balanced", "restricted"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setScenario((s) => ({ ...s, zonePosture: lvl }))}
                    className={`py-2 rounded-lg border capitalize cursor-pointer ${
                      scenario.zonePosture === lvl
                        ? "bg-slate-900 text-white border-slate-900 font-medium"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={scenario.preRegRequired}
                onChange={(e) =>
                  setScenario((s) => ({ ...s, preRegRequired: e.target.checked }))
                }
                className="rounded border-slate-300 text-blue-700"
              />
              <span>Require pre-registration QR for non-delivery visits</span>
            </label>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Check-In Time</p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 mt-0.5">
                  {projected.checkInSec}s
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  vs {baseline.checkInSec}s
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Denied Rate</p>
                <p className="font-mono tabular-nums text-lg font-semibold text-amber-700 mt-0.5">
                  {projected.deniedRate}%
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  vs {baseline.deniedRate}%
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Anomaly Rate</p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 mt-0.5">
                  {projected.anomalyRate}%
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  vs {baseline.anomalyRate}%
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Peak Queue</p>
                <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 mt-0.5">
                  {projected.queueWaitMin}m
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  vs {baseline.queueWaitMin}m
                </p>
              </div>
            </div>

            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="Baseline" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Projected" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {whatIfError && <p className="text-xs text-red-700">{whatIfError}</p>}
            {whatIfText && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {whatIfText}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Privacy & RBAC */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Privacy &amp; GDPR / DPDP Controls
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span className="text-slate-700">Store face embeddings as SHA-256 hashes only</span>
              <input
                type="checkbox"
                checked={privacy.hashOnlyEmbeddings}
                onChange={(e) => onUpdatePrivacy({ hashOnlyEmbeddings: e.target.checked })}
                className="rounded border-slate-300 text-blue-700"
              />
            </label>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span className="text-slate-700">Require explicit biometric consent at kiosk</span>
              <input
                type="checkbox"
                checked={privacy.requireConsent}
                onChange={(e) => onUpdatePrivacy({ requireConsent: e.target.checked })}
                className="rounded border-slate-300 text-blue-700"
              />
            </label>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span className="text-slate-700">Enforce GDPR/DPDP audit trail logging</span>
              <input
                type="checkbox"
                checked={privacy.gdprMode}
                onChange={(e) => onUpdatePrivacy({ gdprMode: e.target.checked })}
                className="rounded border-slate-300 text-blue-700"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <p>
                Expired records (&gt; {privacy.retentionDays}d):{" "}
                <strong className="font-mono text-slate-900">{expiredVisitorCount}</strong>
              </p>
              <p className="text-[11px] text-slate-400">
                Total purged historically: {privacy.purgedRecordsCount}
              </p>
            </div>
            <button
              onClick={onRunPurge}
              disabled={expiredVisitorCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Run 30-Day Purge
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">RBAC Matrix &amp; Models</h3>
            <button
              onClick={() => {
                onRetrainModel();
                setRetrainedMsg("XGBoost risk classifier & IsolationForest recalibrated (ROC-AUC 0.912).");
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Retrain Risk Model
            </button>
          </div>

          {retrainedMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {retrainedMsg}
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-1.5 font-medium">Role</th>
                  <th className="py-1.5 font-medium">Permitted Workspace Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2 font-medium text-slate-900">Reception</td>
                  <td className="py-2">Dashboard, Visitors, Pre-Reg, Check-In, Check-Out</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-slate-900">Security</td>
                  <td className="py-2">All Access Logs, Watchlist, Zones, Anomalies, Kiosk</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-slate-900">Host</td>
                  <td className="py-2">Dashboard, Pre-Registration, Visitors, Hosts</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-slate-900">Facility Mgr</td>
                  <td className="py-2">Operations, Zones, Analytics, Reports, What-If</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium text-slate-900">Admin</td>
                  <td className="py-2">Full platform, Privacy/GDPR, RBAC, Policy Matrix</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
