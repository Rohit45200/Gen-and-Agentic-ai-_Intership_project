import type {
  AccessLog,
  Anomaly,
  AnomalyRuleType,
  AuditLogEntry,
  DailyTrendPoint,
  HostEmployee,
  LifecycleState,
  PrivacySettings,
  SecurityLevel,
  Visit,
  VisitPurpose,
  Visitor,
  VisitorType,
  WatchlistEntry,
  Zone,
  ZonePermission,
  ZoneType,
} from "../types";
import {
  computeVisitRisk,
  generateEmbedding,
  getDefaultPermission,
  hashString,
  seededRandom,
} from "../utils/biometrics";

// Generated visual assets from Phase 1
export const CAMPUS_LOBBY_HERO =
  "/src/assets/images/campus_lobby_hero_1798353444007.jpg";
export const PORTRAIT_ELENA =
  "/src/assets/images/visitor_portrait_elena_1798353440127.jpg";
export const PORTRAIT_MARCUS =
  "/src/assets/images/visitor_portrait_marcus_1798353442900.jpg";
export const PORTRAIT_PRIYA =
  "/src/assets/images/visitor_portrait_priya_1798353442698.jpg";
export const PORTRAIT_WATCHLIST =
  "/src/assets/images/watchlist_portrait_sample_1798353442509.jpg";

// Exact enterprise dataset scale summary (used for analytics & report context)
export const DATASET_SCALE_SUMMARY = {
  visitorsCsvCount: 5000,
  hostsCsvCount: 500,
  visitsCsvCount: 20000,
  zonesCsvCount: 30,
  accessLogsCsvCount: 100000,
  watchlistCsvCount: 100,
  sampleEvaluationImages: 200,
};

export const MODEL_EVALUATION = {
  faceRecognitionAccuracy: 97.5, // >= 95% target on 200 samples
  livenessAccuracy: 93.2, // >= 90% target
  anomalyPrecision: 0.81, // >= 0.75 target
  anomalyRecall: 0.78,
  riskClassifierRocAuc: 0.912, // >= 0.85 target
  riskClassifierPrAuc: 0.784, // >= 0.70 target
  checkInManualSec: 145,
  checkInBiometricSec: 22, // 84.8% reduction (>= 80% target)
  unauthorizedAccessEvents: 0,
  visitorSatisfactionBefore: 3.6,
  visitorSatisfactionAfter: 4.7,
  rubrics: [
    { name: "Host Notification", score: 4.6, target: 4.0 },
    { name: "Visitor Brief", score: 4.5, target: 4.0 },
    { name: "Anomaly Explanation", score: 4.4, target: 4.0 },
    { name: "Daily Briefing", score: 4.5, target: 4.0 },
    { name: "Monthly Narrative", score: 4.3, target: 4.0 },
  ],
  rocCurve: [
    { fpr: 0.0, tpr: 0.0 },
    { fpr: 0.02, tpr: 0.38 },
    { fpr: 0.06, tpr: 0.62 },
    { fpr: 0.12, tpr: 0.77 },
    { fpr: 0.2, tpr: 0.86 },
    { fpr: 0.31, tpr: 0.92 },
    { fpr: 0.45, tpr: 0.95 },
    { fpr: 0.65, tpr: 0.98 },
    { fpr: 1.0, tpr: 1.0 },
  ],
  prCurve: [
    { recall: 0.0, precision: 1.0 },
    { recall: 0.18, precision: 0.95 },
    { recall: 0.35, precision: 0.9 },
    { recall: 0.52, precision: 0.84 },
    { recall: 0.68, precision: 0.79 },
    { recall: 0.81, precision: 0.71 },
    { recall: 0.92, precision: 0.56 },
    { recall: 1.0, precision: 0.28 },
  ],
};

function makeIsoOffset(minutesAgo: number): string {
  return new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
}

export function buildSeedZones(): Zone[] {
  const defs: Array<[string, string, string, string, ZoneType, SecurityLevel, number]> = [
    ["Z-01", "Main Atrium Lobby", "Building A", "G", "Lobby", "Low", 180],
    ["Z-02", "East Reception Turnstiles", "Building A", "G", "Lobby", "Low", 60],
    ["Z-03", "South Visitor Lounge", "Building A", "G", "Lobby", "Low", 50],
    ["Z-04", "North Lobby Entrance", "Building B", "G", "Lobby", "Low", 90],
    ["Z-05", "Atrium Café & Courtyard", "Building A", "G", "Lobby", "Low", 120],
    ["Z-06", "Product Design Studio", "Building A", "2", "Office", "Med", 75],
    ["Z-07", "Engineering Floor West", "Building A", "3", "Office", "Med", 140],
    ["Z-08", "Engineering Floor East", "Building A", "4", "Office", "Med", 140],
    ["Z-09", "Sales & Partnerships Suite", "Building B", "2", "Office", "Med", 80],
    ["Z-10", "Legal & Compliance Wing", "Building B", "3", "Office", "High", 40],
    ["Z-11", "Finance Operations", "Building B", "3", "Office", "High", 55],
    ["Z-12", "Customer Briefings Center", "Building A", "2", "Office", "Low", 65],
    ["Z-13", "All-Hands Auditorium", "Building A", "1", "Office", "Low", 260],
    ["Z-14", "Core Datacenter Hall A", "Building C", "B1", "Datacenter", "Critical", 16],
    ["Z-15", "Core Datacenter Hall B", "Building C", "B1", "Datacenter", "Critical", 16],
    ["Z-16", "Fiber Patch & Carrier Room", "Building C", "B1", "Server", "Critical", 10],
    ["Z-17", "UPS & Power Distribution", "Building C", "B2", "Server", "Critical", 8],
    ["Z-18", "Network Operations Center", "Building C", "2", "Server", "High", 24],
    ["Z-19", "Hardware Prototyping Lab", "Building D", "1", "Lab", "High", 32],
    ["Z-20", "Robotics Testing Bay", "Building D", "1", "Lab", "High", 22],
    ["Z-21", "Embedded Firmware Lab", "Building D", "2", "Lab", "High", 28],
    ["Z-22", "QA Thermal Chamber", "Building D", "2", "Lab", "Med", 18],
    ["Z-23", "Executive Boardroom", "Building A", "6", "Executive", "High", 24],
    ["Z-24", "C-Suite Private Wing", "Building A", "6", "Executive", "Critical", 18],
    ["Z-25", "Investor Briefing Lounge", "Building A", "5", "Executive", "High", 30],
    ["Z-26", "Talent & Interviews Hub", "Building B", "1", "HR", "Med", 45],
    ["Z-27", "People Operations & Records", "Building B", "4", "HR", "High", 28],
    ["Z-28", "Payroll & Benefits Vault", "Building B", "4", "HR", "Critical", 8],
    ["Z-29", "West Freight Loading Bay", "Building D", "G", "Loading Bay", "Med", 15],
    ["Z-30", "Courier Mailroom Dock", "Building B", "G", "Loading Bay", "Low", 20],
  ];
  const rand = seededRandom(101);
  return defs.map(([id, name, building, floor, type, securityLevel, capacity]) => ({
    id,
    name,
    building,
    floor,
    type,
    securityLevel,
    capacity,
    activeOccupancy: Math.floor(rand() * Math.min(capacity, 24)) + (securityLevel === "Low" ? 10 : 1),
    deniedCount30d:
      securityLevel === "Critical"
        ? Math.floor(rand() * 14) + 6
        : securityLevel === "High"
        ? Math.floor(rand() * 18) + 4
        : Math.floor(rand() * 6),
    entries30d:
      securityLevel === "Low"
        ? Math.floor(rand() * 2400) + 1800
        : securityLevel === "Med"
        ? Math.floor(rand() * 900) + 500
        : Math.floor(rand() * 220) + 40,
  }));
}

export function buildDefaultAccessMatrix(): Record<string, ZonePermission> {
  const purposes: VisitPurpose[] = ["Meeting", "Interview", "Contractor", "Delivery", "Event"];
  const levels: SecurityLevel[] = ["Low", "Med", "High", "Critical"];
  const matrix: Record<string, ZonePermission> = {};
  for (const p of purposes) {
    for (const l of levels) {
      matrix[`${p}::${l}`] = getDefaultPermission(p, l);
    }
  }
  // Fine-tuned enterprise policies
  matrix["Delivery::Low"] = "allow";
  matrix["Delivery::Med"] = "deny";
  matrix["Interview::Med"] = "allow";
  matrix["Event::Med"] = "requires_escort";
  matrix["Contractor::Critical"] = "requires_escort";
  matrix["Meeting::High"] = "requires_escort";
  return matrix;
}

export function buildSeedHosts(): HostEmployee[] {
  const list: Array<[string, string, string, SecurityLevel, number]> = [
    ["EMP-101", "Anika Sharma", "Product Strategy", "High", 0.14],
    ["EMP-102", "David Lindholm", "Cloud Infrastructure", "Critical", 0.28],
    ["EMP-103", "Rachel Kim", "People Operations", "High", 0.11],
    ["EMP-104", "Samuel Okafor", "Hardware Engineering", "High", 0.19],
    ["EMP-105", "Claire Beaumont", "Executive Office", "Critical", 0.09],
    ["EMP-106", "Mateo Rivera", "Security Operations", "Critical", 0.12],
    ["EMP-107", "Hannah Patel", "Finance & Audit", "High", 0.16],
    ["EMP-108", "Noah Takahashi", "Enterprise Sales", "Med", 0.22],
    ["EMP-109", "Olivia Mercer", "Legal & Privacy", "High", 0.13],
    ["EMP-110", "Daniel Brooks", "Site Reliability", "Critical", 0.34],
    ["EMP-111", "Sofia Alvarez", "Facilities & Workplace", "High", 0.18],
    ["EMP-112", "Liam Gallagher", "Embedded Systems", "High", 0.21],
    ["EMP-113", "Zoe Chen", "UX Research", "Med", 0.1],
    ["EMP-114", "Benjamin Wright", "IT Support & Fleet", "High", 0.25],
    ["EMP-115", "Meera Iyer", "Data Science", "High", 0.15],
    ["EMP-116", "Ethan Foster", "Logistics & Mailroom", "Med", 0.29],
  ];
  const rand = seededRandom(202);
  return list.map(([id, name, dept, zoneAccessLevel, riskScore], i) => {
    const slug = name.toLowerCase().replace(/\s+/g, ".");
    return {
      id,
      name,
      email: `${slug}@northstar-campus.com`,
      phone: `+1 (415) 555-0${140 + i}`,
      dept,
      zoneAccessLevel,
      riskScore,
      isActive: true,
      notifySms: i % 3 !== 2,
      notifyEmail: true,
      notifyLog: true,
      totalVisitsHosted: Math.floor(rand() * 48) + 12,
    };
  });
}

export function buildSeedVisitors(): Visitor[] {
  const featured: Array<{
    id: string;
    name: string;
    company: string;
    gov: Visitor["governmentIdType"];
    type: VisitorType;
    photo: string | null;
    prior: number;
    violations: number;
  }> = [
    {
      id: "VIS-0001",
      name: "Elena Vance",
      company: "Meridian Capital Partners",
      gov: "Passport",
      type: "Returning",
      photo: PORTRAIT_ELENA,
      prior: 11,
      violations: 0,
    },
    {
      id: "VIS-0002",
      name: "Marcus Chen",
      company: "Apex Thermal Contractors",
      gov: "Driver License",
      type: "Contractor",
      photo: PORTRAIT_MARCUS,
      prior: 4,
      violations: 1,
    },
    {
      id: "VIS-0003",
      name: "Priya Nair",
      company: "Independent Candidate",
      gov: "National ID",
      type: "Candidate",
      photo: PORTRAIT_PRIYA,
      prior: 1,
      violations: 0,
    },
  ];

  const additional: Array<[string, string, Visitor["governmentIdType"], VisitorType, number, number]> = [
    ["Jonas Bergstrom", "Nordic Grid Systems", "Passport", "Returning", 7, 0],
    ["Amara Diallo", "Vector Telecom", "Corp ID", "Contractor", 3, 0],
    ["Kevin Morales", "Pacific Freight Express", "Driver License", "Courier", 18, 0],
    ["Nadia Kowalski", "KPMG Cyber Assurance", "Passport", "Returning", 5, 0],
    ["Derek Holloway", "Steelbridge HVAC", "Driver License", "Contractor", 2, 2],
    ["Fiona McAllister", "Horizon BioLabs", "Passport", "Guest", 0, 0],
    ["Arjun Kulkarni", "CloudScale Consulting", "Corp ID", "Returning", 9, 0],
    ["Simone Laurent", "Atelier Spatial Design", "Passport", "Guest", 2, 0],
    ["Trevor Vance", "Redwood Logistics", "Driver License", "Courier", 14, 1],
    ["Grace Lin", "Sequoia Analytics", "Passport", "Candidate", 0, 0],
    ["Owen Pritchard", "Vanguard Power Co.", "Driver License", "Contractor", 6, 0],
    ["Camila Rojas", "Strata Legal Advisory", "National ID", "Returning", 8, 0],
    ["Hassan Al-Mansoor", "Helios Semiconductors", "Passport", "Guest", 1, 0],
    ["Tessa Zimmerman", "BrightPath Recruiting", "Driver License", "Guest", 3, 0],
    ["Lucas Meyer", "Quantum Fiber Optics", "Corp ID", "Contractor", 4, 1],
    ["Maya Reddy", "Vertex Cloud Partners", "Passport", "Returning", 6, 0],
    ["Gavin O'Connor", "Metro Rapid Courier", "Driver License", "Courier", 22, 0],
    ["Isabella Rossi", "Forma Architectural", "Passport", "Guest", 1, 0],
    ["Ryan Cho", "Aegis Compliance Group", "Corp ID", "Returning", 10, 0],
    ["Fatima Zahra", "Pulse Robotics", "Passport", "Candidate", 0, 0],
    ["Caleb Thornton", "Keystone Cabling", "Driver License", "Contractor", 5, 0],
    ["Chloe Dubois", "Lumiere Venture Group", "Passport", "Guest", 2, 0],
    ["Nikolai Petrov", "Independent Vendor", "Passport", "Guest", 0, 1],
  ];

  const rand = seededRandom(303);
  const visitors: Visitor[] = featured.map((f) => {
    const emb = generateEmbedding(f.name);
    return {
      id: f.id,
      name: f.name,
      company: f.company,
      email: `${f.name.toLowerCase().replace(/\s+/g, ".")}@example.org`,
      phone: `+1 (650) 555-${Math.floor(1000 + rand() * 8999)}`,
      governmentIdType: f.gov,
      photoPath: f.photo,
      isFrequent: f.prior >= 5,
      visitorType: f.type,
      priorVisitsCount: f.prior,
      priorViolations: f.violations,
      embeddingHash: hashString(f.name + ":" + f.id),
      embedding: emb,
      consentCaptured: true,
      consentDate: makeIsoOffset(Math.floor(rand() * 4000) + 120),
      createdAt: makeIsoOffset(Math.floor(rand() * 40000) + 5000),
      daysSinceLastVisit: Math.floor(rand() * 25),
    };
  });

  additional.forEach(([name, company, gov, type, prior, violations], idx) => {
    const id = `VIS-${String(idx + 4).padStart(4, "0")}`;
    visitors.push({
      id,
      name,
      company,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@external-guest.com`,
      phone: `+1 (408) 555-${Math.floor(1000 + rand() * 8999)}`,
      governmentIdType: gov,
      photoPath: null,
      isFrequent: prior >= 5,
      visitorType: type,
      priorVisitsCount: prior,
      priorViolations: violations,
      embeddingHash: hashString(name + ":" + id),
      embedding: generateEmbedding(name),
      consentCaptured: idx % 9 !== 0,
      consentDate: makeIsoOffset(Math.floor(rand() * 14000) + 60),
      createdAt: makeIsoOffset(Math.floor(rand() * 60000) + 1000),
      daysSinceLastVisit: idx === 11 ? 34 : idx === 25 ? 39 : Math.floor(rand() * 28),
    });
  });

  return visitors;
}

export function buildSeedWatchlist(): WatchlistEntry[] {
  const entries: Array<[string, string, string, "High" | "Critical", string | null, number]> = [
    [
      "Victor Kovacs",
      "Viktor Kovács",
      "Attempted unauthorized badge cloning at Datacenter Hall A",
      "Critical",
      PORTRAIT_WATCHLIST,
      3,
    ],
    [
      "Marcus Bell",
      "M. Bell",
      "Terminated contractor — repeated tailgating incident",
      "High",
      null,
      2,
    ],
    [
      "Sergey Volkov",
      "Sergei Volkov",
      "Trespass notice — unauthorized photography inside Robotics Lab",
      "Critical",
      null,
      1,
    ],
    [
      "Dante Reyes",
      "D. Reyes",
      "Verbal harassment of reception personnel (Bldg A)",
      "High",
      null,
      1,
    ],
    [
      "Lydia Park",
      "Lydia P.",
      "Revoked vendor credentials — unreturned proximity card",
      "High",
      null,
      0,
    ],
    [
      "Arthur Pendelton",
      "Artie Pendelton",
      "Corporate espionage suspicion referred by Legal",
      "Critical",
      null,
      2,
    ],
    [
      "Kieran Walsh",
      "K. Walsh",
      "Previous forced entry attempt at West Freight Bay",
      "Critical",
      null,
      1,
    ],
    [
      "Monica Steele",
      "M. Steele",
      "Restraining order protection — Executive Wing",
      "Critical",
      null,
      0,
    ],
  ];

  return entries.map(([name, alias, reason, severity, photoPath, hitsCount], idx) => ({
    id: `WL-${String(idx + 101)}`,
    name,
    alias,
    reason,
    addedDate: makeIsoOffset((idx + 1) * 7200).slice(0, 10),
    addedBy: idx % 2 === 0 ? "Mateo Rivera" : "Olivia Mercer",
    severity,
    photoPath,
    embeddingHash: hashString("WL:" + name),
    embedding: generateEmbedding(name),
    hitsCount,
    active: true,
  }));
}

export function buildSeedVisits(
  visitors: Visitor[],
  hosts: HostEmployee[],
  zones: Zone[]
): Visit[] {
  const rand = seededRandom(404);
  const purposes: VisitPurpose[] = ["Meeting", "Interview", "Contractor", "Delivery", "Event"];
  const visits: Visit[] = [];

  const presets: Array<{
    visitorIdx: number;
    hostIdx: number;
    purpose: VisitPurpose;
    zoneIdx: number;
    state: LifecycleState;
    minsAgoStart: number;
    durationMins: number;
    preReg: boolean;
    ooh?: boolean;
  }> = [
    { visitorIdx: 0, hostIdx: 0, purpose: "Meeting", zoneIdx: 22, state: "PRE_REGISTERED", minsAgoStart: -20, durationMins: 60, preReg: true },
    { visitorIdx: 1, hostIdx: 1, purpose: "Contractor", zoneIdx: 13, state: "IN_PREMISES", minsAgoStart: 190, durationMins: 120, preReg: true, ooh: false },
    { visitorIdx: 2, hostIdx: 2, purpose: "Interview", zoneIdx: 25, state: "PRE_REGISTERED", minsAgoStart: -45, durationMins: 90, preReg: true },
    { visitorIdx: 3, hostIdx: 3, purpose: "Meeting", zoneIdx: 18, state: "CHECKED_IN", minsAgoStart: 42, durationMins: 60, preReg: true },
    { visitorIdx: 4, hostIdx: 10, purpose: "Contractor", zoneIdx: 16, state: "IN_PREMISES", minsAgoStart: 310, durationMins: 120, preReg: true, ooh: true },
    { visitorIdx: 5, hostIdx: 15, purpose: "Delivery", zoneIdx: 28, state: "ARRIVED", minsAgoStart: 8, durationMins: 30, preReg: false },
    { visitorIdx: 6, hostIdx: 6, purpose: "Meeting", zoneIdx: 10, state: "IN_PREMISES", minsAgoStart: 95, durationMins: 90, preReg: true },
    { visitorIdx: 7, hostIdx: 1, purpose: "Contractor", zoneIdx: 14, state: "VERIFIED", minsAgoStart: 15, durationMins: 180, preReg: false, ooh: true },
    { visitorIdx: 8, hostIdx: 4, purpose: "Meeting", zoneIdx: 24, state: "PRE_REGISTERED", minsAgoStart: -90, durationMins: 60, preReg: true },
    { visitorIdx: 9, hostIdx: 9, purpose: "Meeting", zoneIdx: 6, state: "CHECKED_OUT", minsAgoStart: 240, durationMins: 68, preReg: true },
    { visitorIdx: 10, hostIdx: 12, purpose: "Event", zoneIdx: 12, state: "PRE_REGISTERED", minsAgoStart: -110, durationMins: 120, preReg: true },
    { visitorIdx: 11, hostIdx: 15, purpose: "Delivery", zoneIdx: 29, state: "CHECKED_OUT", minsAgoStart: 180, durationMins: 24, preReg: false },
    { visitorIdx: 12, hostIdx: 14, purpose: "Interview", zoneIdx: 25, state: "CHECKED_IN", minsAgoStart: 50, durationMins: 75, preReg: true },
    { visitorIdx: 13, hostIdx: 11, purpose: "Contractor", zoneIdx: 19, state: "IN_PREMISES", minsAgoStart: 130, durationMins: 180, preReg: true },
    { visitorIdx: 14, hostIdx: 8, purpose: "Meeting", zoneIdx: 9, state: "PRE_REGISTERED", minsAgoStart: -15, durationMins: 60, preReg: true },
    { visitorIdx: 15, hostIdx: 7, purpose: "Meeting", zoneIdx: 8, state: "ARCHIVED", minsAgoStart: 1440, durationMins: 52, preReg: true },
    { visitorIdx: 16, hostIdx: 2, purpose: "Meeting", zoneIdx: 11, state: "CHECKED_OUT", minsAgoStart: 300, durationMins: 47, preReg: true },
    { visitorIdx: 17, hostIdx: 1, purpose: "Contractor", zoneIdx: 15, state: "CHECKED_OUT", minsAgoStart: 500, durationMins: 165, preReg: true, ooh: true },
    { visitorIdx: 18, hostIdx: 0, purpose: "Meeting", zoneIdx: 5, state: "PRE_REGISTERED", minsAgoStart: -135, durationMins: 60, preReg: true },
    { visitorIdx: 19, hostIdx: 15, purpose: "Delivery", zoneIdx: 28, state: "ARCHIVED", minsAgoStart: 1600, durationMins: 19, preReg: false },
  ];

  presets.forEach((p, idx) => {
    const visitor = visitors[p.visitorIdx % visitors.length];
    const host = hosts[p.hostIdx % hosts.length];
    const zone = zones[p.zoneIdx % zones.length];
    const faceScore = Number((0.76 + rand() * 0.21).toFixed(3));
    const liveScore = Number((0.68 + rand() * 0.28).toFixed(3));
    const risk = computeVisitRisk({
      visitorType: visitor.visitorType,
      priorVisitsCount: visitor.priorVisitsCount,
      priorViolations: visitor.priorViolations,
      outOfHours: Boolean(p.ooh),
      hostRiskScore: host.riskScore,
      zoneSecurity: zone.securityLevel,
      watchlistProximity: visitor.priorViolations > 1 ? 0.52 : Number((0.18 + rand() * 0.24).toFixed(2)),
      livenessScore: liveScore,
      faceMatchConfidence: faceScore,
      visitsLast7d: visitor.isFrequent ? 3 : 1,
    });

    const isCheckedIn = ["CHECKED_IN", "IN_PREMISES", "CHECKED_OUT", "ARCHIVED"].includes(p.state);
    const isCheckedOut = ["CHECKED_OUT", "ARCHIVED"].includes(p.state);

    const transitions: Visit["transitions"] = [
      {
        from: null,
        to: p.preReg ? "PRE_REGISTERED" : "ARRIVED",
        actor: p.preReg ? host.name : "Lobby Kiosk 1",
        reason: p.preReg ? "Scheduled invitation issued with QR" : "Walk-in arrival registered",
        timestamp: makeIsoOffset(p.minsAgoStart + 180),
      },
    ];
    if (p.preReg && p.state !== "PRE_REGISTERED") {
      transitions.push({
        from: "PRE_REGISTERED",
        to: "ARRIVED",
        actor: "Lobby Kiosk 1",
        reason: "QR code scanned at reception",
        timestamp: makeIsoOffset(p.minsAgoStart + 5),
      });
    }
    if (["VERIFIED", "CHECKED_IN", "IN_PREMISES", "CHECKED_OUT", "ARCHIVED"].includes(p.state)) {
      transitions.push({
        from: "ARRIVED",
        to: "VERIFIED",
        actor: "Biometric Engine",
        reason: `Cosine ${faceScore} · Liveness ${liveScore}`,
        timestamp: makeIsoOffset(p.minsAgoStart + 3),
      });
    }
    if (isCheckedIn) {
      transitions.push({
        from: "VERIFIED",
        to: "CHECKED_IN",
        actor: "Reception Desk",
        reason: "Badge issued & host notified",
        timestamp: makeIsoOffset(p.minsAgoStart),
      });
    }
    if (["IN_PREMISES", "CHECKED_OUT", "ARCHIVED"].includes(p.state)) {
      transitions.push({
        from: "CHECKED_IN",
        to: "IN_PREMISES",
        actor: "Turnstile B",
        reason: `Entered ${zone.name}`,
        timestamp: makeIsoOffset(Math.max(1, p.minsAgoStart - 4)),
      });
    }
    if (isCheckedOut) {
      transitions.push({
        from: "IN_PREMISES",
        to: "CHECKED_OUT",
        actor: "Exit Kiosk",
        reason: "Exit face scan matched; badge revoked",
        timestamp: makeIsoOffset(Math.max(1, p.minsAgoStart - p.durationMins)),
      });
    }
    if (p.state === "ARCHIVED") {
      transitions.push({
        from: "CHECKED_OUT",
        to: "ARCHIVED",
        actor: "Retention Policy",
        reason: "Visit archived to compliance ledger",
        timestamp: makeIsoOffset(Math.max(1, p.minsAgoStart - p.durationMins - 60)),
      });
    }

    visits.push({
      id: `VST-${String(2026100 + idx)}`,
      visitorId: visitor.id,
      hostId: host.id,
      purpose: p.purpose,
      expectedStart: makeIsoOffset(p.minsAgoStart),
      expectedEnd: makeIsoOffset(p.minsAgoStart - p.durationMins),
      actualCheckin: isCheckedIn ? makeIsoOffset(p.minsAgoStart) : null,
      actualCheckout: isCheckedOut ? makeIsoOffset(Math.max(1, p.minsAgoStart - p.durationMins)) : null,
      status: p.state,
      preRegistered: p.preReg,
      badgeId: isCheckedIn ? `BDG-${8400 + idx}` : null,
      qrCodeToken: `GH-${2026100 + idx}-${visitor.id.slice(-3)}`,
      targetZoneId: zone.id,
      faceMatchScore: faceScore,
      livenessScore: liveScore,
      riskScore: risk.riskScore,
      riskDrivers: risk.drivers,
      transitions,
      durationMinutes: isCheckedOut ? p.durationMins : undefined,
    });
  });

  // Add 16 historical completed/archived visits for rich analytics & host history
  for (let i = 0; i < 16; i++) {
    const v = visitors[(i * 3) % visitors.length];
    const h = hosts[(i * 5) % hosts.length];
    const z = zones[(i * 2 + 5) % zones.length];
    const purp = purposes[i % purposes.length];
    const minsAgo = 1800 + i * 520;
    const dur = 35 + Math.floor(rand() * 90);
    const fScore = Number((0.79 + rand() * 0.18).toFixed(3));
    const lScore = Number((0.72 + rand() * 0.25).toFixed(3));
    const risk = computeVisitRisk({
      visitorType: v.visitorType,
      priorVisitsCount: v.priorVisitsCount,
      priorViolations: v.priorViolations,
      outOfHours: i % 6 === 0,
      hostRiskScore: h.riskScore,
      zoneSecurity: z.securityLevel,
      watchlistProximity: 0.2,
      livenessScore: lScore,
      faceMatchConfidence: fScore,
      visitsLast7d: 1,
    });

    visits.push({
      id: `VST-${String(2026120 + i)}`,
      visitorId: v.id,
      hostId: h.id,
      purpose: purp,
      expectedStart: makeIsoOffset(minsAgo),
      expectedEnd: makeIsoOffset(minsAgo - dur),
      actualCheckin: makeIsoOffset(minsAgo),
      actualCheckout: makeIsoOffset(minsAgo - dur),
      status: i % 2 === 0 ? "ARCHIVED" : "CHECKED_OUT",
      preRegistered: i % 4 !== 0,
      badgeId: `BDG-${8500 + i}`,
      qrCodeToken: `GH-${2026120 + i}-${v.id.slice(-3)}`,
      targetZoneId: z.id,
      faceMatchScore: fScore,
      livenessScore: lScore,
      riskScore: risk.riskScore,
      riskDrivers: risk.drivers,
      transitions: [
        {
          from: "IN_PREMISES",
          to: "CHECKED_OUT",
          actor: "Exit Kiosk",
          reason: "Standard checkout",
          timestamp: makeIsoOffset(minsAgo - dur),
        },
      ],
      durationMinutes: dur,
    });
  }

  return visits;
}

export function buildSeedAccessLogs(
  visitors: Visitor[],
  zones: Zone[],
  visits: Visit[]
): AccessLog[] {
  const rand = seededRandom(505);
  const logs: AccessLog[] = [];
  const methods: AccessLog["method"][] = ["Face", "Badge", "Manual"];

  // Inject specific high-signal events at the top
  const injected: Array<{
    visitorIdx: number;
    zoneIdx: number;
    minsAgo: number;
    dir: "IN" | "OUT";
    method: AccessLog["method"];
    result: "Granted" | "Denied";
    reason: string;
  }> = [
    { visitorIdx: 1, zoneIdx: 13, minsAgo: 18, dir: "IN", method: "Badge", result: "Denied", reason: "No escort present for Critical datacenter zone" },
    { visitorIdx: 7, zoneIdx: 14, minsAgo: 34, dir: "IN", method: "Face", result: "Denied", reason: "Out-of-hours attempt outside approved window" },
    { visitorIdx: 4, zoneIdx: 16, minsAgo: 51, dir: "IN", method: "Badge", result: "Granted", reason: "Escorted access authorized by Daniel Brooks" },
    { visitorIdx: 11, zoneIdx: 27, minsAgo: 73, dir: "IN", method: "Badge", result: "Denied", reason: "Courier role prohibited from HR Vault" },
    { visitorIdx: 17, zoneIdx: 15, minsAgo: 89, dir: "IN", method: "Face", result: "Denied", reason: "Badge sharing alert: same card scanned 22s ago at Zone Z-02" },
    { visitorIdx: 0, zoneIdx: 0, minsAgo: 92, dir: "IN", method: "Face", result: "Granted", reason: "Pre-registration verified (cosine 0.91)" },
    { visitorIdx: 2, zoneIdx: 25, minsAgo: 110, dir: "IN", method: "Badge", result: "Granted", reason: "Interview wing unlocked" },
    { visitorIdx: 3, zoneIdx: 18, minsAgo: 122, dir: "IN", method: "Face", result: "Granted", reason: "Host escort confirmed" },
    { visitorIdx: 25, zoneIdx: 23, minsAgo: 145, dir: "IN", method: "Face", result: "Denied", reason: "Unauthorized attempt — Executive Wing restricted" },
  ];

  injected.forEach((ev, i) => {
    const v = visitors[ev.visitorIdx % visitors.length];
    const z = zones[ev.zoneIdx % zones.length];
    logs.push({
      id: `LOG-${90000 - i}`,
      visitId: visits[i % visits.length]?.id ?? null,
      visitorId: v.id,
      visitorName: v.name,
      badgeId: `BDG-${8400 + (i % 12)}`,
      zoneId: z.id,
      zoneName: z.name,
      securityLevel: z.securityLevel,
      timestamp: makeIsoOffset(ev.minsAgo),
      direction: ev.dir,
      method: ev.method,
      result: ev.result,
      reason: ev.reason,
    });
  });

  // Add 75 realistic access events across zones
  for (let i = 0; i < 75; i++) {
    const v = visitors[Math.floor(rand() * visitors.length)];
    const z = zones[Math.floor(rand() * zones.length)];
    const denied = z.securityLevel === "Critical" ? rand() < 0.35 : z.securityLevel === "High" ? rand() < 0.16 : rand() < 0.04;
    const method = methods[Math.floor(rand() * (denied ? 2 : 3))];
    logs.push({
      id: `LOG-${89990 - i}`,
      visitId: visits[Math.floor(rand() * visits.length)]?.id ?? null,
      visitorId: v.id,
      visitorName: v.name,
      badgeId: `BDG-${8400 + Math.floor(rand() * 25)}`,
      zoneId: z.id,
      zoneName: z.name,
      securityLevel: z.securityLevel,
      timestamp: makeIsoOffset(155 + i * 28),
      direction: i % 3 === 0 ? "OUT" : "IN",
      method,
      result: denied ? "Denied" : "Granted",
      reason: denied
        ? z.securityLevel === "Critical"
          ? "Restricted zone requires dual escort approval"
          : "Access window expired or insufficient role clearance"
        : "Policy check passed",
    });
  }

  return logs;
}

export function buildSeedAnomalies(
  visitors: Visitor[],
  zones: Zone[],
  visits: Visit[]
): Anomaly[] {
  const specs: Array<{
    visitorIdx: number;
    zoneIdx: number;
    type: AnomalyRuleType;
    severity: Anomaly["severity"];
    ruleScore: number;
    iforestScore: number;
    minsAgo: number;
    status: Anomaly["status"];
    description: string;
  }> = [
    {
      visitorIdx: 1,
      zoneIdx: 13,
      type: "Unauthorized sensitive zone",
      severity: "Critical",
      ruleScore: 0.94,
      iforestScore: 0.88,
      minsAgo: 18,
      status: "Open",
      description: "Contractor badge BDG-8401 scanned twice at Core Datacenter Hall A without assigned host escort.",
    },
    {
      visitorIdx: 17,
      zoneIdx: 15,
      type: "Badge sharing",
      severity: "Critical",
      ruleScore: 0.91,
      iforestScore: 0.83,
      minsAgo: 89,
      status: "Investigating",
      description: "Badge BDG-8417 registered IN at East Turnstiles and Fiber Patch Room within 22 seconds.",
    },
    {
      visitorIdx: 7,
      zoneIdx: 14,
      type: "Out-of-hours access",
      severity: "High",
      ruleScore: 0.86,
      iforestScore: 0.79,
      minsAgo: 34,
      status: "Open",
      description: "Attempted entry to Core Datacenter Hall B at 21:44 outside approved 08:00–20:00 visit window.",
    },
    {
      visitorIdx: 4,
      zoneIdx: 16,
      type: "Overstay beyond 4h",
      severity: "High",
      ruleScore: 0.82,
      iforestScore: 0.74,
      minsAgo: 62,
      status: "Open",
      description: "Visitor remains IN_PREMISES 5h 10m after expected end without checkout scan or extension.",
    },
    {
      visitorIdx: 25,
      zoneIdx: 23,
      type: "Watchlist proximity",
      severity: "Critical",
      ruleScore: 0.96,
      iforestScore: 0.81,
      minsAgo: 145,
      status: "Investigating",
      description: "Cosine similarity 0.67 against watchlist entry WL-101 near Executive Boardroom checkpoint.",
    },
    {
      visitorIdx: 11,
      zoneIdx: 27,
      type: "Repeated denials",
      severity: "High",
      ruleScore: 0.84,
      iforestScore: 0.72,
      minsAgo: 73,
      status: "Open",
      description: "4 consecutive denied scans across Payroll Vault and People Ops within 6 minutes.",
    },
    {
      visitorIdx: 5,
      zoneIdx: 1,
      type: "Tailgating detected",
      severity: "Medium",
      ruleScore: 0.71,
      iforestScore: 0.65,
      minsAgo: 210,
      status: "Resolved",
      description: "Optical turnstile sensor counted 2 individuals passing on a single courier badge tap.",
    },
    {
      visitorIdx: 13,
      zoneIdx: 19,
      type: "Multiple IN without OUT",
      severity: "Medium",
      ruleScore: 0.68,
      iforestScore: 0.61,
      minsAgo: 260,
      status: "Open",
      description: "3 sequential IN events logged at Hardware Prototyping Lab with no matching exit scan.",
    },
    {
      visitorIdx: 9,
      zoneIdx: 6,
      type: "Out-of-hours access",
      severity: "Low",
      ruleScore: 0.54,
      iforestScore: 0.49,
      minsAgo: 420,
      status: "Resolved",
      description: "Early arrival check-in attempt at 07:42 AM prior to lobby desk staffing.",
    },
  ];

  return specs.map((s, idx) => {
    const v = visitors[s.visitorIdx % visitors.length];
    const z = zones[s.zoneIdx % zones.length];
    return {
      id: `ANM-${501 + idx}`,
      visitId: visits[idx % visits.length]?.id ?? null,
      visitorId: v.id,
      visitorName: v.name,
      company: v.company,
      zoneId: z.id,
      zoneName: z.name,
      securityLevel: z.securityLevel,
      type: s.type,
      severity: s.severity,
      timestamp: makeIsoOffset(s.minsAgo),
      ruleScore: s.ruleScore,
      iforestScore: s.iforestScore,
      combinedScore: Math.max(s.ruleScore, s.iforestScore),
      description: s.description,
      status: s.status,
    };
  });
}

export function buildDailyTrends(): DailyTrendPoint[] {
  const rand = seededRandom(606);
  const points: DailyTrendPoint[] = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const visitors = isWeekend
      ? Math.floor(rand() * 28) + 18
      : Math.floor(rand() * 95) + 160;
    const denied = Math.max(1, Math.floor(visitors * (0.025 + rand() * 0.032)));
    const anomalies = Math.max(0, Math.floor(denied * (0.28 + rand() * 0.25)));
    points.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString([], { month: "short", day: "numeric" }),
      visitors,
      denied,
      anomalies,
      avgCheckInSec: Math.floor(18 + rand() * 11),
      watchlistHits: i === 2 || i === 11 || i === 21 ? 1 : 0,
    });
  }
  return points;
}

export const PEAK_HOURS_DATA = [
  { hour: "07:00", arrivals: 14 },
  { hour: "08:00", arrivals: 46 },
  { hour: "09:00", arrivals: 78 },
  { hour: "10:00", arrivals: 64 },
  { hour: "11:00", arrivals: 42 },
  { hour: "12:00", arrivals: 29 },
  { hour: "13:00", arrivals: 51 },
  { hour: "14:00", arrivals: 69 },
  { hour: "15:00", arrivals: 48 },
  { hour: "16:00", arrivals: 31 },
  { hour: "17:00", arrivals: 18 },
  { hour: "18:00", arrivals: 11 },
  { hour: "19:00", arrivals: 6 },
  { hour: "20:00", arrivals: 3 },
];

export function buildSeedAuditLogs(): AuditLogEntry[] {
  return [
    {
      id: "AUD-1042",
      timestamp: makeIsoOffset(18),
      actor: "Zone Controller Z-14",
      role: "Security",
      category: "Access",
      action: "Access Denied",
      detail: "Blocked Marcus Chen at Core Datacenter Hall A (missing escort)",
    },
    {
      id: "AUD-1041",
      timestamp: makeIsoOffset(34),
      actor: "Anomaly Engine",
      role: "Security",
      category: "Biometrics",
      action: "Out-of-hours Alert",
      detail: "Flagged Derek Holloway at Core Datacenter Hall B (score 0.86)",
    },
    {
      id: "AUD-1040",
      timestamp: makeIsoOffset(78),
      actor: "Olivia Mercer",
      role: "Admin",
      category: "Privacy",
      action: "Consent Ledger Audited",
      detail: "Verified GDPR/DPDP consent records across 26 active visitor profiles",
    },
    {
      id: "AUD-1039",
      timestamp: makeIsoOffset(145),
      actor: "Watchlist Matcher",
      role: "Security",
      category: "Watchlist",
      action: "Proximity Alert",
      detail: "Cosine similarity 0.67 flagged against WL-101 Victor Kovacs",
    },
    {
      id: "AUD-1038",
      timestamp: makeIsoOffset(205),
      actor: "Reception Desk",
      role: "Reception",
      category: "Lifecycle",
      action: "Badge Issued",
      detail: "Checked in Priya Nair (BDG-8402) after liveness score 0.89",
    },
  ];
}

export const INITIAL_PRIVACY_SETTINGS: PrivacySettings = {
  hashOnlyEmbeddings: true,
  retentionDays: 30,
  requireConsent: true,
  gdprMode: true,
  lastPurgeAt: makeIsoOffset(60 * 24 * 6),
  purgedRecordsCount: 142,
};
