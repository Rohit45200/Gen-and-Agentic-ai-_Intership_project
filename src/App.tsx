import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  Grid3x3,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ScanFace,
  Settings2,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type {
  AccessLog,
  Anomaly,
  AuditLogEntry,
  DailyTrendPoint,
  GenAiLogEntry,
  HostEmployee,
  NavTab,
  PrivacySettings,
  SecurityLevel,
  UserRole,
  Visit,
  VisitPurpose,
  Visitor,
  WatchlistEntry,
  Zone,
  ZonePermission,
} from "./types";
import {
  INITIAL_PRIVACY_SETTINGS,
  MODEL_EVALUATION,
  PEAK_HOURS_DATA,
  buildDailyTrends,
  buildDefaultAccessMatrix,
  buildSeedAccessLogs,
  buildSeedAnomalies,
  buildSeedAuditLogs,
  buildSeedHosts,
  buildSeedVisitors,
  buildSeedVisits,
  buildSeedWatchlist,
  buildSeedZones,
} from "./data/seedData";
import {
  computeVisitRisk,
  generateEmbedding,
  hashString,
  validateTransition,
  type WhatIfInput,
  type WhatIfResult,
} from "./utils/biometrics";
import { DashboardView } from "./components/DashboardView";
import { CheckInKiosk } from "./components/CheckInKiosk";
import {
  CheckOutView,
  HostsView,
  PreRegistrationView,
  VisitorsView,
} from "./components/DirectoryViews";
import {
  AccessLogsView,
  AnomaliesView,
  WatchlistView,
  ZonesMatrixView,
} from "./components/SecurityViews";
import {
  AdminView,
  AnalyticsView,
  ReportsView,
} from "./components/IntelligenceViews";

const ALL_TABS: Array<{
  id: NavTab;
  label: string;
  group: "Operations" | "Security" | "Insights";
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", group: "Operations", icon: LayoutDashboard },
  { id: "visitors", label: "Visitors", group: "Operations", icon: Users },
  { id: "prereg", label: "Pre-Registration", group: "Operations", icon: QrCode },
  { id: "checkin", label: "Check-In", group: "Operations", icon: ScanFace },
  { id: "checkout", label: "Check-Out", group: "Operations", icon: LogOut },
  { id: "logs", label: "Access Logs", group: "Security", icon: ClipboardCheck },
  { id: "watchlist", label: "Watchlist", group: "Security", icon: UserCheck },
  { id: "zones", label: "Zones", group: "Security", icon: Grid3x3 },
  { id: "hosts", label: "Hosts", group: "Security", icon: Building2 },
  { id: "anomalies", label: "Anomalies", group: "Security", icon: ShieldAlert },
  { id: "analytics", label: "Analytics", group: "Insights", icon: BarChart3 },
  { id: "reports", label: "Reports", group: "Insights", icon: FileBarChart2 },
  { id: "admin", label: "Admin", group: "Insights", icon: Settings2 },
];

const ROLE_ALLOWED_TABS: Record<UserRole, NavTab[]> = {
  Reception: ["dashboard", "visitors", "prereg", "checkin", "checkout", "hosts"],
  Security: [
    "dashboard",
    "checkin",
    "checkout",
    "logs",
    "watchlist",
    "zones",
    "anomalies",
    "reports",
  ],
  Host: ["dashboard", "visitors", "prereg", "hosts"],
  "Facility Manager": [
    "dashboard",
    "visitors",
    "zones",
    "logs",
    "anomalies",
    "analytics",
    "reports",
    "admin",
  ],
  Admin: ALL_TABS.map((t) => t.id),
};

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export default function App() {
  const initialSeed = useMemo(() => {
    const zones = buildSeedZones();
    const hosts = buildSeedHosts();
    const visitors = buildSeedVisitors();
    const watchlist = buildSeedWatchlist();
    const visits = buildSeedVisits(visitors, hosts, zones);
    const accessLogs = buildSeedAccessLogs(visitors, zones, visits);
    const anomalies = buildSeedAnomalies(visitors, zones, visits);
    const dailyTrends = buildDailyTrends();
    const auditLogs = buildSeedAuditLogs();
    const accessMatrix = buildDefaultAccessMatrix();
    return {
      zones,
      hosts,
      visitors,
      watchlist,
      visits,
      accessLogs,
      anomalies,
      dailyTrends,
      auditLogs,
      accessMatrix,
    };
  }, []);

  const [role, setRole] = useState<UserRole>("Admin");
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [zones] = useState<Zone[]>(initialSeed.zones);
  const [hosts, setHosts] = useState<HostEmployee[]>(initialSeed.hosts);
  const [visitors, setVisitors] = useState<Visitor[]>(initialSeed.visitors);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(initialSeed.watchlist);
  const [visits, setVisits] = useState<Visit[]>(initialSeed.visits);
  const [accessLogs, setAccessLogs] = useState<AccessLog[]>(initialSeed.accessLogs);
  const [anomalies, setAnomalies] = useState<Anomaly[]>(initialSeed.anomalies);
  const [dailyTrends] = useState<DailyTrendPoint[]>(initialSeed.dailyTrends);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(initialSeed.auditLogs);
  const [genAiLogs, setGenAiLogs] = useState<GenAiLogEntry[]>([]);
  const [accessMatrix, setAccessMatrix] = useState<Record<string, ZonePermission>>(
    initialSeed.accessMatrix
  );
  const [privacy, setPrivacy] = useState<PrivacySettings>(INITIAL_PRIVACY_SETTINGS);

  const [preselectedVisitId, setPreselectedVisitId] = useState<string | null>(null);
  const [dailyBriefingText, setDailyBriefingText] = useState("");
  const [monthlyNarrativeText, setMonthlyNarrativeText] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Sync allowed tab when role switches
  const allowedTabIds = ROLE_ALLOWED_TABS[role];
  useEffect(() => {
    if (!allowedTabIds.includes(activeTab)) {
      setActiveTab("dashboard");
    }
  }, [role, activeTab, allowedTabIds]);

  // Fetch existing server GenAI logs on mount
  useEffect(() => {
    fetch("/api/genai/logs")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.logs)) setGenAiLogs(d.logs);
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const pushAudit = (
    category: AuditLogEntry["category"],
    action: string,
    detail: string
  ) => {
    const entry: AuditLogEntry = {
      id: `AUD-${1050 + auditLogs.length}`,
      timestamp: new Date().toISOString(),
      actor: `${role} Console`,
      role,
      category,
      action,
      detail,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const handleSendToKiosk = (visitId?: string) => {
    setPreselectedVisitId(visitId ?? null);
    setActiveTab("checkin");
  };

  // Pre-registration creation
  const handleCreatePreReg = (payload: {
    name: string;
    company: string;
    email: string;
    hostId: string;
    purpose: VisitPurpose;
    zoneId: string;
    expectedStart: string;
    durationMinutes: number;
  }): Visit => {
    const visitorId = `VIS-${String(visitors.length + 1).padStart(4, "0")}`;
    const newVisitor: Visitor = {
      id: visitorId,
      name: payload.name,
      company: payload.company,
      email: payload.email,
      phone: "+1 (415) 555-0199",
      governmentIdType: "Driver License",
      photoPath: null,
      isFrequent: false,
      visitorType: payload.purpose === "Contractor" ? "Contractor" : payload.purpose === "Interview" ? "Candidate" : payload.purpose === "Delivery" ? "Courier" : "Guest",
      priorVisitsCount: 0,
      priorViolations: 0,
      embeddingHash: hashString(`${payload.name}:${visitorId}`),
      embedding: generateEmbedding(payload.name),
      consentCaptured: false,
      consentDate: "",
      createdAt: new Date().toISOString(),
      daysSinceLastVisit: 0,
    };
    setVisitors((prev) => [newVisitor, ...prev]);

    const host = hosts.find((h) => h.id === payload.hostId) ?? hosts[0];
    const zone = zones.find((z) => z.id === payload.zoneId) ?? zones[0];
    const risk = computeVisitRisk({
      visitorType: newVisitor.visitorType,
      priorVisitsCount: 0,
      priorViolations: 0,
      outOfHours: false,
      hostRiskScore: host.riskScore,
      zoneSecurity: zone.securityLevel,
      watchlistProximity: 0.14,
      livenessScore: 0.85,
      faceMatchConfidence: 0.9,
      visitsLast7d: 0,
    });

    const visitNum = 2026200 + visits.length;
    const endIso = new Date(
      new Date(payload.expectedStart).getTime() + payload.durationMinutes * 60000
    ).toISOString();

    const newVisit: Visit = {
      id: `VST-${visitNum}`,
      visitorId,
      hostId: payload.hostId,
      purpose: payload.purpose,
      expectedStart: payload.expectedStart,
      expectedEnd: endIso,
      actualCheckin: null,
      actualCheckout: null,
      status: "PRE_REGISTERED",
      preRegistered: true,
      badgeId: null,
      qrCodeToken: `GH-${visitNum}-${visitorId.slice(-3)}`,
      targetZoneId: payload.zoneId,
      faceMatchScore: 0,
      livenessScore: 0,
      riskScore: risk.riskScore,
      riskDrivers: risk.drivers,
      transitions: [
        {
          from: null,
          to: "PRE_REGISTERED",
          actor: host.name,
          reason: "Pre-registration invitation created",
          timestamp: new Date().toISOString(),
        },
      ],
    };
    setVisits((prev) => [newVisit, ...prev]);
    pushAudit("Lifecycle", "Pre-Registration Created", `${payload.name} (${payload.company}) invited by ${host.name}`);
    showToast(`Pre-registration created · ${newVisit.qrCodeToken}`);
    return newVisit;
  };

  // Complete Check-In with lifecycle transition validation
  const handleCompleteCheckIn = (payload: {
    visitorId: string;
    existingVisitId?: string;
    hostId: string;
    zoneId: string;
    purpose: Visit["purpose"];
    faceMatchScore: number;
    livenessScore: number;
    badgeId: string;
    hostNotificationText?: string;
    visitorBriefText?: string;
  }): Visit => {
    const now = new Date().toISOString();
    const visitor = visitors.find((v) => v.id === payload.visitorId);
    const zone = zones.find((z) => z.id === payload.zoneId) ?? zones[0];
    const host = hosts.find((h) => h.id === payload.hostId) ?? hosts[0];

    let updatedVisit: Visit;
    const existing = payload.existingVisitId
      ? visits.find((v) => v.id === payload.existingVisitId)
      : undefined;

    if (existing) {
      const checkValid = validateTransition(existing.status, "ARRIVED");
      if (!checkValid.valid && existing.status !== "ARRIVED" && existing.status !== "VERIFIED") {
        showToast(checkValid.reason ?? "Visit cannot be re-checked in.");
      }
      updatedVisit = {
        ...existing,
        status: "CHECKED_IN",
        actualCheckin: now,
        badgeId: payload.badgeId,
        faceMatchScore: payload.faceMatchScore,
        livenessScore: payload.livenessScore,
        hostNotificationText: payload.hostNotificationText,
        visitorBriefText: payload.visitorBriefText,
        transitions: [
          ...existing.transitions,
          {
            from: existing.status,
            to: "VERIFIED",
            actor: "Biometric Engine",
            reason: `Cosine ${payload.faceMatchScore} · Liveness ${payload.livenessScore}`,
            timestamp: now,
          },
          {
            from: "VERIFIED",
            to: "CHECKED_IN",
            actor: `${role} Kiosk`,
            reason: `Badge ${payload.badgeId} printed`,
            timestamp: now,
          },
        ],
      };
      setVisits((prev) => prev.map((v) => (v.id === existing.id ? updatedVisit : v)));
    } else {
      const risk = computeVisitRisk({
        visitorType: visitor?.visitorType ?? "Guest",
        priorVisitsCount: visitor?.priorVisitsCount ?? 0,
        priorViolations: visitor?.priorViolations ?? 0,
        outOfHours: false,
        hostRiskScore: host.riskScore,
        zoneSecurity: zone.securityLevel,
        watchlistProximity: 0.16,
        livenessScore: payload.livenessScore,
        faceMatchConfidence: payload.faceMatchScore,
        visitsLast7d: 1,
      });
      updatedVisit = {
        id: `VST-${2026300 + visits.length}`,
        visitorId: payload.visitorId,
        hostId: payload.hostId,
        purpose: payload.purpose,
        expectedStart: now,
        expectedEnd: new Date(Date.now() + 60 * 60000).toISOString(),
        actualCheckin: now,
        actualCheckout: null,
        status: "CHECKED_IN",
        preRegistered: false,
        badgeId: payload.badgeId,
        qrCodeToken: `GH-${2026300 + visits.length}`,
        targetZoneId: payload.zoneId,
        faceMatchScore: payload.faceMatchScore,
        livenessScore: payload.livenessScore,
        riskScore: risk.riskScore,
        riskDrivers: risk.drivers,
        hostNotificationText: payload.hostNotificationText,
        visitorBriefText: payload.visitorBriefText,
        transitions: [
          {
            from: null,
            to: "CHECKED_IN",
            actor: `${role} Kiosk`,
            reason: `Walk-in biometric check-in · ${payload.badgeId}`,
            timestamp: now,
          },
        ],
      };
      setVisits((prev) => [updatedVisit, ...prev]);
    }

    const logEntry: AccessLog = {
      id: `LOG-${90100 + accessLogs.length}`,
      visitId: updatedVisit.id,
      visitorId: payload.visitorId,
      visitorName: visitor?.name ?? "Visitor",
      badgeId: payload.badgeId,
      zoneId: zones[0].id,
      zoneName: zones[0].name,
      securityLevel: "Low",
      timestamp: now,
      direction: "IN",
      method: "Face",
      result: "Granted",
      reason: `Kiosk check-in verified (cosine ${payload.faceMatchScore}, liveness ${payload.livenessScore})`,
    };
    setAccessLogs((prev) => [logEntry, ...prev]);
    pushAudit("Lifecycle", "Visitor Checked In", `${visitor?.name} issued ${payload.badgeId} for ${zone.name}`);
    showToast(`Checked in ${visitor?.name} · Badge ${payload.badgeId}`);
    return updatedVisit;
  };

  // Watchlist block handler
  const handleRecordWatchlistBlock = (name: string, detail: string) => {
    const now = new Date().toISOString();
    setWatchlist((prev) =>
      prev.map((w) =>
        w.name.toLowerCase() === name.toLowerCase()
          ? { ...w, hitsCount: w.hitsCount + 1 }
          : w
      )
    );
    const logEntry: AccessLog = {
      id: `LOG-${90100 + accessLogs.length}`,
      visitId: null,
      visitorId: null,
      visitorName: name,
      badgeId: null,
      zoneId: "Z-01",
      zoneName: "Main Atrium Lobby",
      securityLevel: "Low",
      timestamp: now,
      direction: "IN",
      method: "Face",
      result: "Denied",
      reason: detail,
    };
    setAccessLogs((prev) => [logEntry, ...prev]);
    const newAnomaly: Anomaly = {
      id: `ANM-${520 + anomalies.length}`,
      visitId: null,
      visitorId: "WATCHLIST",
      visitorName: name,
      company: "Watchlist Subject",
      zoneId: "Z-01",
      zoneName: "Main Atrium Lobby",
      securityLevel: "Low",
      type: "Watchlist proximity",
      severity: "Critical",
      timestamp: now,
      ruleScore: 0.99,
      iforestScore: 0.89,
      combinedScore: 0.99,
      description: detail,
      status: "Open",
    };
    setAnomalies((prev) => [newAnomaly, ...prev]);
    pushAudit("Watchlist", "Entry Blocked", detail);
    showToast(`Watchlist alert: ${name} blocked at kiosk`);
  };

  const handleRecordLivenessFail = (name: string, reason: string) => {
    pushAudit("Biometrics", "Liveness Check Failed", `${name}: ${reason}`);
    showToast(`Liveness failed for ${name}`);
  };

  // Check-Out & Auto-Checkout
  const handleCheckOut = (visitId: string) => {
    const target = visits.find((v) => v.id === visitId);
    if (!target) return;
    const check = validateTransition(target.status, "CHECKED_OUT");
    if (!check.valid) {
      showToast(check.reason ?? "Invalid transition");
      return;
    }
    const now = new Date();
    const durationMins = target.actualCheckin
      ? Math.max(1, Math.round((now.getTime() - new Date(target.actualCheckin).getTime()) / 60000))
      : 45;
    setVisits((prev) =>
      prev.map((v) =>
        v.id === visitId
          ? {
              ...v,
              status: "CHECKED_OUT",
              actualCheckout: now.toISOString(),
              durationMinutes: durationMins,
              transitions: [
                ...v.transitions,
                {
                  from: v.status,
                  to: "CHECKED_OUT",
                  actor: `${role} Desk`,
                  reason: "Exit scan matched; badge revoked",
                  timestamp: now.toISOString(),
                },
              ],
            }
          : v
      )
    );
    const vis = visitors.find((x) => x.id === target.visitorId);
    pushAudit("Lifecycle", "Visitor Checked Out", `${vis?.name} (${target.badgeId}) · duration ${durationMins} min`);
    showToast(`Checked out ${vis?.name} (${durationMins} min)`);
  };

  const handleAutoCheckoutAll = () => {
    const activeCount = visits.filter(
      (v) => v.status === "CHECKED_IN" || v.status === "IN_PREMISES"
    ).length;
    if (!activeCount) return;
    const now = new Date().toISOString();
    setVisits((prev) =>
      prev.map((v) =>
        v.status === "CHECKED_IN" || v.status === "IN_PREMISES"
          ? {
              ...v,
              status: "ARCHIVED",
              actualCheckout: now,
              durationMinutes: v.actualCheckin
                ? Math.max(1, Math.round((Date.now() - new Date(v.actualCheckin).getTime()) / 60000))
                : 120,
            }
          : v
      )
    );
    pushAudit("Lifecycle", "End-of-Day Auto-Checkout", `Closed and archived ${activeCount} active visits`);
    showToast(`Auto-checked out ${activeCount} visitors`);
  };

  // Watchlist add
  const handleAddWatchlist = (payload: {
    name: string;
    alias: string;
    reason: string;
    severity: "High" | "Critical";
  }) => {
    const entry: WatchlistEntry = {
      id: `WL-${110 + watchlist.length}`,
      name: payload.name,
      alias: payload.alias,
      reason: payload.reason,
      addedDate: new Date().toISOString().slice(0, 10),
      addedBy: `${role} Officer`,
      severity: payload.severity,
      photoPath: null,
      embeddingHash: hashString("WL:" + payload.name),
      embedding: generateEmbedding(payload.name),
      hitsCount: 0,
      active: true,
    };
    setWatchlist((prev) => [entry, ...prev]);
    pushAudit("Watchlist", "Entry Added", `${payload.name} (${payload.severity})`);
    showToast(`Added ${payload.name} to watchlist`);
  };

  // Matrix toggle
  const handleToggleMatrixCell = (purpose: VisitPurpose, level: SecurityLevel) => {
    const key = `${purpose}::${level}`;
    const order: ZonePermission[] = ["allow", "requires_escort", "deny"];
    const next = order[(order.indexOf(accessMatrix[key] ?? "deny") + 1) % order.length];
    setAccessMatrix((prev) => ({ ...prev, [key]: next }));
    pushAudit("Config", "Access Matrix Updated", `${purpose} × ${level} → ${next}`);
  };

  // Hosts notification prefs
  const handleToggleHostPref = (
    hostId: string,
    pref: "notifySms" | "notifyEmail" | "notifyLog"
  ) => {
    setHosts((prev) =>
      prev.map((h) => (h.id === hostId ? { ...h, [pref]: !h[pref] } : h))
    );
  };

  // Anomaly status
  const handleUpdateAnomalyStatus = (id: string, status: Anomaly["status"]) => {
    setAnomalies((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    pushAudit("Access", "Anomaly Status Updated", `${id} → ${status}`);
  };

  // Privacy purge
  const expiredVisitorCount = visitors.filter((v) => v.daysSinceLastVisit > privacy.retentionDays).length;
  const handleRunPurge = () => {
    if (!expiredVisitorCount) return;
    setVisitors((prev) => prev.filter((v) => v.daysSinceLastVisit <= privacy.retentionDays));
    setPrivacy((p) => ({
      ...p,
      lastPurgeAt: new Date().toISOString(),
      purgedRecordsCount: p.purgedRecordsCount + expiredVisitorCount,
    }));
    pushAudit("Privacy", "30-Day Retention Purge", `Removed ${expiredVisitorCount} expired visitor profiles`);
    showToast(`Purged ${expiredVisitorCount} expired visitor records`);
  };

  // GenAI Server-Side Actions
  const appendGenAiLog = (log?: GenAiLogEntry) => {
    if (log) setGenAiLogs((prev) => [log, ...prev]);
  };

  const handleGenerateHostNotification = async (payload: {
    visitorName: string;
    company: string;
    purpose: string;
    hostName: string;
    location: string;
    arrivalTime: string;
    etaMinutes: number;
  }) => {
    const res = await postJson<{ text: string; log: GenAiLogEntry }>(
      "/api/genai/host-notification",
      payload
    );
    appendGenAiLog(res.log);
    return res.text;
  };

  const handleGenerateVisitorBrief = async (payload: {
    visitorName: string;
    company: string;
    hostName: string;
    hostDept: string;
    purpose: string;
    zoneName: string;
    durationMinutes: number;
  }) => {
    const res = await postJson<{ text: string; log: GenAiLogEntry }>(
      "/api/genai/visitor-brief",
      payload
    );
    appendGenAiLog(res.log);
    return res.text;
  };

  const handleExplainAnomaly = async (anomaly: Anomaly) => {
    const res = await postJson<{ text: string; log: GenAiLogEntry }>(
      "/api/genai/anomaly-explanation",
      { anomaly }
    );
    appendGenAiLog(res.log);
    setAnomalies((prev) =>
      prev.map((a) => (a.id === anomaly.id ? { ...a, aiExplanation: res.text } : a))
    );
  };

  const handleGenerateDailyBriefing = async () => {
    const topHosts = [...hosts]
      .sort((a, b) => b.totalVisitsHosted - a.totalVisitsHosted)
      .slice(0, 3)
      .map((h) => ({ name: h.name, dept: h.dept, visits: h.totalVisitsHosted }));
    const purposeCounts = ["Meeting", "Interview", "Contractor", "Delivery", "Event"].map((p) => ({
      purpose: p,
      count: visits.filter((v) => v.purpose === p).length,
    }));
    const stats = {
      date: new Date().toISOString().slice(0, 10),
      volume: {
        today: dailyTrends[dailyTrends.length - 1]?.visitors ?? 0,
        yesterday: dailyTrends[dailyTrends.length - 2]?.visitors ?? 0,
        activeOnSite: visits.filter((v) => v.status === "CHECKED_IN" || v.status === "IN_PREMISES").length,
      },
      topHosts,
      topPurposes: purposeCounts,
      topAnomalies: anomalies.slice(0, 5).map((a) => ({
        id: a.id,
        type: a.type,
        visitor: a.visitorName,
        zone: a.zoneName,
        severity: a.severity,
        score: a.combinedScore,
      })),
      watchlistHits: watchlist
        .filter((w) => w.hitsCount > 0)
        .map((w) => ({ id: w.id, name: w.name, hits: w.hitsCount })),
      deniedCount: accessLogs.filter((l) => l.result === "Denied").length,
      avgCheckInSec: MODEL_EVALUATION.checkInBiometricSec,
    };
    const res = await postJson<{ text: string; log: GenAiLogEntry }>(
      "/api/genai/daily-briefing",
      { stats }
    );
    appendGenAiLog(res.log);
    setDailyBriefingText(res.text);
  };

  const handleGenerateMonthlyNarrative = async () => {
    const total30d = dailyTrends.reduce((sum, d) => sum + d.visitors, 0);
    const totalDenied = dailyTrends.reduce((sum, d) => sum + d.denied, 0);
    const totalAnom = dailyTrends.reduce((sum, d) => sum + d.anomalies, 0);
    const summary = {
      period: "Last 30 Days",
      volume: {
        totalVisitors: total30d,
        avgDaily: Math.round(total30d / dailyTrends.length),
        avgCheckInSec: MODEL_EVALUATION.checkInBiometricSec,
        manualBaselineSec: MODEL_EVALUATION.checkInManualSec,
      },
      peakHours: PEAK_HOURS_DATA.slice(0, 6),
      hostEngagement: [...hosts]
        .sort((a, b) => b.totalVisitsHosted - a.totalVisitsHosted)
        .slice(0, 4)
        .map((h) => ({ name: h.name, dept: h.dept, hosted: h.totalVisitsHosted })),
      zonePatterns: [...zones]
        .sort((a, b) => b.deniedCount30d - a.deniedCount30d)
        .slice(0, 5)
        .map((z) => ({ zone: z.name, level: z.securityLevel, denied30d: z.deniedCount30d })),
      incidents: {
        deniedEvents: totalDenied,
        flaggedAnomalies: totalAnom,
        watchlistBlocks: watchlist.reduce((s, w) => s + w.hitsCount, 0),
        unauthorizedEntries: 0,
      },
      topAnomalies: anomalies.slice(0, 4).map((a) => ({ type: a.type, zone: a.zoneName, severity: a.severity })),
      modelMetrics: {
        faceAccuracy: `${MODEL_EVALUATION.faceRecognitionAccuracy}%`,
        livenessAccuracy: `${MODEL_EVALUATION.livenessAccuracy}%`,
        anomalyPrecision: MODEL_EVALUATION.anomalyPrecision,
        rocAuc: MODEL_EVALUATION.riskClassifierRocAuc,
        prAuc: MODEL_EVALUATION.riskClassifierPrAuc,
      },
    };
    const res = await postJson<{ text: string; log: GenAiLogEntry }>(
      "/api/genai/monthly-narrative",
      { summary }
    );
    appendGenAiLog(res.log);
    setMonthlyNarrativeText(res.text);
  };

  const handleExplainWhatIf = async (
    scenario: WhatIfInput,
    baseline: WhatIfResult,
    projected: WhatIfResult
  ) => {
    const res = await postJson<{ text: string; log: GenAiLogEntry }>(
      "/api/genai/whatif-explanation",
      { scenario, baseline, projected }
    );
    appendGenAiLog(res.log);
    return res.text;
  };

  const activeTabMeta = ALL_TABS.find((t) => t.id === activeTab) ?? ALL_TABS[0];
  const visibleTabs = ALL_TABS.filter((t) => allowedTabIds.includes(t.id));

  const renderGroup = (group: "Operations" | "Security" | "Insights") => {
    const items = visibleTabs.filter((t) => t.group === group);
    if (!items.length) return null;
    return (
      <div key={group} className="mb-5">
        <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-500">{group}</p>
        <div className="space-y-0.5">
          {items.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-blue-700 text-white"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 opacity-90" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 bg-slate-950 text-slate-200 border-r border-slate-900 shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-800/80">
          <button
            onClick={() => setActiveTab("dashboard")}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Gatehouse
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {renderGroup("Operations")}
          {renderGroup("Security")}
          {renderGroup("Insights")}
        </nav>

        <div className="p-4 border-t border-slate-800/80">
          <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
            Active Role Scope
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-2.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white border border-slate-700 focus:outline-none focus:border-blue-500"
          >
            <option value="Admin">Admin</option>
            <option value="Security">Security</option>
            <option value="Reception">Reception</option>
            <option value="Facility Manager">Facility Manager</option>
            <option value="Host">Host</option>
          </select>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 bg-slate-950 text-slate-200 flex flex-col h-full">
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-800">
              <span className="text-lg font-bold text-white">Gatehouse</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4">
              {renderGroup("Operations")}
              {renderGroup("Security")}
              {renderGroup("Insights")}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <label className="block text-[11px] text-slate-400 mb-1">Active Role Scope</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-2.5 py-2 text-xs rounded-lg bg-slate-900 text-white border border-slate-700"
              >
                <option value="Admin">Admin</option>
                <option value="Security">Security</option>
                <option value="Reception">Reception</option>
                <option value="Facility Manager">Facility Manager</option>
                <option value="Host">Host</option>
              </select>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-5 lg:px-7 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {activeTabMeta.group}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {activeTabMeta.label}
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0">
            <span>Role:</span>
            <span className="font-medium text-slate-900">{role}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="tabular-nums">
              {visits.filter((v) => v.status === "CHECKED_IN" || v.status === "IN_PREMISES").length} On Site
            </span>
          </div>

          <button
            onClick={() => setActiveTab("checkin")}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Check-In Kiosk
          </button>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 p-5 lg:p-7 max-w-[1440px] w-full mx-auto">
          {activeTab === "dashboard" && (
            <DashboardView
              visitors={visitors}
              hosts={hosts}
              zones={zones}
              visits={visits}
              accessLogs={accessLogs}
              anomalies={anomalies}
              watchlist={watchlist}
              dailyTrends={dailyTrends}
              onNavigate={setActiveTab}
              dailyBriefingText={dailyBriefingText}
              onGenerateDailyBriefing={handleGenerateDailyBriefing}
            />
          )}

          {activeTab === "visitors" && (
            <VisitorsView
              visitors={visitors}
              visits={visits}
              hosts={hosts}
              onSendToKiosk={handleSendToKiosk}
            />
          )}

          {activeTab === "prereg" && (
            <PreRegistrationView
              visitors={visitors}
              hosts={hosts}
              zones={zones}
              visits={visits}
              onCreatePreReg={handleCreatePreReg}
              onSendToKiosk={handleSendToKiosk}
            />
          )}

          {activeTab === "checkin" && (
            <CheckInKiosk
              visitors={visitors}
              hosts={hosts}
              zones={zones}
              visits={visits}
              watchlist={watchlist}
              preselectedVisitId={preselectedVisitId}
              requireConsent={privacy.requireConsent}
              onCompleteCheckIn={handleCompleteCheckIn}
              onRecordWatchlistBlock={handleRecordWatchlistBlock}
              onRecordLivenessFail={handleRecordLivenessFail}
              onGenerateHostNotification={handleGenerateHostNotification}
              onGenerateVisitorBrief={handleGenerateVisitorBrief}
            />
          )}

          {activeTab === "checkout" && (
            <CheckOutView
              visitors={visitors}
              hosts={hosts}
              zones={zones}
              visits={visits}
              onCheckOut={handleCheckOut}
              onAutoCheckoutAll={handleAutoCheckoutAll}
            />
          )}

          {activeTab === "logs" && <AccessLogsView logs={accessLogs} />}

          {activeTab === "watchlist" && (
            <WatchlistView watchlist={watchlist} onAddEntry={handleAddWatchlist} />
          )}

          {activeTab === "zones" && (
            <ZonesMatrixView
              zones={zones}
              matrix={accessMatrix}
              canEdit={role === "Admin" || role === "Security"}
              onToggleMatrixCell={handleToggleMatrixCell}
            />
          )}

          {activeTab === "hosts" && (
            <HostsView hosts={hosts} onTogglePref={handleToggleHostPref} />
          )}

          {activeTab === "anomalies" && (
            <AnomaliesView
              anomalies={anomalies}
              onUpdateStatus={handleUpdateAnomalyStatus}
              onExplainAnomaly={handleExplainAnomaly}
            />
          )}

          {activeTab === "analytics" && (
            <AnalyticsView
              visits={visits}
              hosts={hosts}
              zones={zones}
              dailyTrends={dailyTrends}
            />
          )}

          {activeTab === "reports" && (
            <ReportsView
              dailyBriefingText={dailyBriefingText}
              monthlyNarrativeText={monthlyNarrativeText}
              auditLogs={auditLogs}
              genAiLogs={genAiLogs}
              onGenerateDaily={handleGenerateDailyBriefing}
              onGenerateMonthly={handleGenerateMonthlyNarrative}
            />
          )}

          {activeTab === "admin" && (
            <AdminView
              privacy={privacy}
              expiredVisitorCount={expiredVisitorCount}
              onUpdatePrivacy={(patch) => {
                setPrivacy((p) => ({ ...p, ...patch }));
                pushAudit("Privacy", "Settings Updated", JSON.stringify(patch));
              }}
              onRunPurge={handleRunPurge}
              onRetrainModel={() =>
                pushAudit("Config", "Model Retrained", "XGBoost + IsolationForest recalibrated")
              }
              onExplainWhatIf={handleExplainWhatIf}
            />
          )}
        </main>
      </div>

      {/* Transient Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg border border-slate-700">
          <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
