export type UserRole =
  | "Reception"
  | "Security"
  | "Host"
  | "Facility Manager"
  | "Admin";

export type NavTab =
  | "dashboard"
  | "visitors"
  | "prereg"
  | "checkin"
  | "checkout"
  | "logs"
  | "watchlist"
  | "zones"
  | "hosts"
  | "anomalies"
  | "analytics"
  | "reports"
  | "admin";

export type LifecycleState =
  | "PRE_REGISTERED"
  | "ARRIVED"
  | "VERIFIED"
  | "CHECKED_IN"
  | "IN_PREMISES"
  | "CHECKED_OUT"
  | "ARCHIVED";

export type VisitPurpose =
  | "Meeting"
  | "Interview"
  | "Contractor"
  | "Delivery"
  | "Event";

export type VisitorType = "Guest" | "Returning" | "Contractor" | "Candidate" | "Courier";

export type ZoneType =
  | "Lobby"
  | "Office"
  | "Datacenter"
  | "Lab"
  | "Executive"
  | "HR"
  | "Server"
  | "Loading Bay";

export type SecurityLevel = "Low" | "Med" | "High" | "Critical";

export type ZonePermission = "allow" | "deny" | "requires_escort";

export interface Visitor {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  governmentIdType: "Passport" | "Driver License" | "National ID" | "Corp ID";
  photoPath: string | null;
  isFrequent: boolean;
  visitorType: VisitorType;
  priorVisitsCount: number;
  priorViolations: number;
  embeddingHash: string;
  embedding: number[];
  consentCaptured: boolean;
  consentDate: string;
  createdAt: string;
  daysSinceLastVisit: number;
}

export interface HostEmployee {
  id: string;
  name: string;
  email: string;
  phone: string;
  dept: string;
  zoneAccessLevel: SecurityLevel;
  riskScore: number;
  isActive: boolean;
  notifySms: boolean;
  notifyEmail: boolean;
  notifyLog: boolean;
  totalVisitsHosted: number;
}

export interface Zone {
  id: string;
  name: string;
  building: string;
  floor: string;
  type: ZoneType;
  securityLevel: SecurityLevel;
  capacity: number;
  activeOccupancy: number;
  deniedCount30d: number;
  entries30d: number;
}

export interface TransitionLog {
  from: LifecycleState | null;
  to: LifecycleState;
  actor: string;
  reason: string;
  timestamp: string;
}

export interface RiskDriver {
  feature: string;
  value: string;
  shapImpact: number; // positive increases risk, negative reduces risk
}

export interface Visit {
  id: string;
  visitorId: string;
  hostId: string;
  purpose: VisitPurpose;
  expectedStart: string;
  expectedEnd: string;
  actualCheckin: string | null;
  actualCheckout: string | null;
  status: LifecycleState;
  preRegistered: boolean;
  badgeId: string | null;
  qrCodeToken: string;
  targetZoneId: string;
  faceMatchScore: number;
  livenessScore: number;
  riskScore: number;
  riskDrivers: RiskDriver[];
  hostNotificationText?: string;
  visitorBriefText?: string;
  transitions: TransitionLog[];
  durationMinutes?: number;
}

export interface AccessLog {
  id: string;
  visitId: string | null;
  visitorId: string | null;
  visitorName: string;
  badgeId: string | null;
  zoneId: string;
  zoneName: string;
  securityLevel: SecurityLevel;
  timestamp: string;
  direction: "IN" | "OUT";
  method: "Face" | "Badge" | "Manual";
  result: "Granted" | "Denied";
  reason: string;
}

export interface WatchlistEntry {
  id: string;
  name: string;
  alias: string;
  reason: string;
  addedDate: string;
  addedBy: string;
  severity: "High" | "Critical";
  photoPath: string | null;
  embeddingHash: string;
  embedding: number[];
  hitsCount: number;
  active: boolean;
}

export type AnomalyRuleType =
  | "Out-of-hours access"
  | "Tailgating detected"
  | "Badge sharing"
  | "Repeated denials"
  | "Unauthorized sensitive zone"
  | "Multiple IN without OUT"
  | "Overstay beyond 4h"
  | "Watchlist proximity";

export interface Anomaly {
  id: string;
  visitId: string | null;
  visitorId: string;
  visitorName: string;
  company: string;
  zoneId: string;
  zoneName: string;
  securityLevel: SecurityLevel;
  type: AnomalyRuleType;
  severity: "Low" | "Medium" | "High" | "Critical";
  timestamp: string;
  ruleScore: number;
  iforestScore: number;
  combinedScore: number;
  description: string;
  status: "Open" | "Investigating" | "Resolved";
  aiExplanation?: string;
}

export interface GenAiLogEntry {
  id: string;
  timestamp: string;
  type:
    | "host_notification"
    | "visitor_brief"
    | "anomaly_explanation"
    | "daily_briefing"
    | "monthly_narrative"
    | "whatif_explanation";
  subject: string;
  wordCount: number;
  output: string;
  model: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  category: "Lifecycle" | "Biometrics" | "Access" | "Privacy" | "Watchlist" | "Config";
  action: string;
  detail: string;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  visitors: number;
  denied: number;
  anomalies: number;
  avgCheckInSec: number;
  watchlistHits: number;
}

export interface PrivacySettings {
  hashOnlyEmbeddings: boolean;
  retentionDays: number;
  requireConsent: boolean;
  gdprMode: boolean;
  lastPurgeAt: string | null;
  purgedRecordsCount: number;
}
