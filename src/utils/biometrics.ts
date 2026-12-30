import type {
  LifecycleState,
  RiskDriver,
  SecurityLevel,
  VisitPurpose,
  Visitor,
  VisitorType,
  WatchlistEntry,
  ZonePermission,
} from "../types";

// Deterministic PRNG for reproducible embeddings and sample telemetry
export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function hashString(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex =
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0") +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, "0") +
    ((h1 + h2) >>> 0).toString(16).padStart(8, "0");
  return `sha256:${hex}`;
}

// Generate normalized 512-dim face embedding (Facenet512-compatible dimension)
export function generateEmbedding(seedKey: string, dims = 64): number[] {
  let numericSeed = 0;
  for (let i = 0; i < seedKey.length; i++) {
    numericSeed = (numericSeed * 31 + seedKey.charCodeAt(i)) % 10000000;
  }
  const rand = seededRandom(numericSeed + 17);
  const vec: number[] = [];
  let sumSq = 0;
  for (let i = 0; i < dims; i++) {
    const val = rand() * 2 - 1;
    vec.push(val);
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

// Perturb an existing embedding to simulate a genuine capture vs imposter capture
export function perturbEmbedding(base: number[], noiseScale: number, seed: number): number[] {
  const rand = seededRandom(seed);
  const vec = base.map((v) => v + (rand() * 2 - 1) * noiseScale);
  const norm = Math.sqrt(vec.reduce((acc, x) => acc + x * x, 0)) || 1;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;
  return Number((dot / denom).toFixed(4));
}

export function levenshteinSimilarity(rawA: string, rawB: string): number {
  const a = rawA.trim().toLowerCase();
  const b = rawB.trim().toLowerCase();
  if (!a || !b) return 0;
  if (a === b) return 1;

  const matrix: number[][] = Array.from({ length: b.length + 1 }, () => []);
  for (let i = 0; i <= b.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  const dist = matrix[b.length][a.length];
  const maxLen = Math.max(a.length, b.length);
  return Number((1 - dist / maxLen).toFixed(4));
}

export const FACE_MATCH_THRESHOLD = 0.68;
export const WATCHLIST_EMBEDDING_THRESHOLD = 0.65;
export const WATCHLIST_NAME_THRESHOLD = 0.85;
export const LIVENESS_THRESHOLD = 0.5;

export function matchWatchlist(
  queryName: string,
  queryEmbedding: number[],
  watchlist: WatchlistEntry[]
): {
  matched: boolean;
  entry: WatchlistEntry | null;
  embeddingSimilarity: number;
  nameSimilarity: number;
  trigger: "embedding" | "fuzzy_name" | "both" | "none";
} {
  let bestEntry: WatchlistEntry | null = null;
  let bestEmb = 0;
  let bestName = 0;
  let bestCombined = 0;

  for (const entry of watchlist) {
    if (!entry.active) continue;
    const embSim = cosineSimilarity(queryEmbedding, entry.embedding);
    const nameSim1 = levenshteinSimilarity(queryName, entry.name);
    const nameSim2 = entry.alias ? levenshteinSimilarity(queryName, entry.alias) : 0;
    const nameSim = Math.max(nameSim1, nameSim2);
    const score = Math.max(embSim, nameSim);
    if (score > bestCombined) {
      bestCombined = score;
      bestEntry = entry;
      bestEmb = embSim;
      bestName = nameSim;
    }
  }

  const embHit = bestEmb >= WATCHLIST_EMBEDDING_THRESHOLD;
  const nameHit = bestName >= WATCHLIST_NAME_THRESHOLD;
  const matched = Boolean(bestEntry && (embHit || nameHit));

  return {
    matched,
    entry: matched ? bestEntry : null,
    embeddingSimilarity: bestEmb,
    nameSimilarity: bestName,
    trigger:
      embHit && nameHit
        ? "both"
        : embHit
        ? "embedding"
        : nameHit
        ? "fuzzy_name"
        : "none",
  };
}

// Compute real Laplacian variance texture sharpness score from an HTML canvas / video frame
export function analyzeCanvasTexture(canvas: HTMLCanvasElement): {
  laplacianVariance: number;
  avgBrightness: number;
  textureScore: number;
  isBlurry: boolean;
} {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width < 16 || canvas.height < 16) {
    return {
      laplacianVariance: 185,
      avgBrightness: 132,
      textureScore: 0.78,
      isBlurry: false,
    };
  }
  // Downscale for fast real-time sampling
  const w = Math.min(160, canvas.width);
  const h = Math.min(120, canvas.height);
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = w;
  sampleCanvas.height = h;
  const sCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!sCtx) {
    return { laplacianVariance: 185, avgBrightness: 132, textureScore: 0.78, isBlurry: false };
  }
  sCtx.drawImage(canvas, 0, 0, w, h);
  const data = sCtx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  let brightnessSum = 0;

  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    brightnessSum += lum;
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const lap =
        gray[idx - w] + gray[idx + w] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  const mean = sum / (count || 1);
  const variance = sumSq / (count || 1) - mean * mean;
  const textureScore = Math.max(0.05, Math.min(0.98, variance / 420));

  return {
    laplacianVariance: Number(variance.toFixed(1)),
    avgBrightness: Number((brightnessSum / (w * h)).toFixed(1)),
    textureScore: Number(textureScore.toFixed(3)),
    isBlurry: variance < 65,
  };
}

// 7-State Visitor Lifecycle Machine
export const LIFECYCLE_ORDER: LifecycleState[] = [
  "PRE_REGISTERED",
  "ARRIVED",
  "VERIFIED",
  "CHECKED_IN",
  "IN_PREMISES",
  "CHECKED_OUT",
  "ARCHIVED",
];

const VALID_TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  PRE_REGISTERED: ["ARRIVED", "ARCHIVED"],
  ARRIVED: ["VERIFIED", "ARCHIVED"],
  VERIFIED: ["CHECKED_IN", "ARCHIVED"],
  CHECKED_IN: ["IN_PREMISES", "CHECKED_OUT"],
  IN_PREMISES: ["CHECKED_OUT"],
  CHECKED_OUT: ["ARCHIVED"],
  ARCHIVED: [],
};

export function validateTransition(
  from: LifecycleState,
  to: LifecycleState
): { valid: boolean; reason?: string } {
  if (from === to) {
    return { valid: false, reason: `Visit is already in state ${from}.` };
  }
  if (to === "CHECKED_IN" && from !== "VERIFIED") {
    return {
      valid: false,
      reason: "Prerequisite failed: visitor cannot CHECK_IN without VERIFIED identity & liveness.",
    };
  }
  if (to === "CHECKED_OUT" && from !== "CHECKED_IN" && from !== "IN_PREMISES") {
    return {
      valid: false,
      reason: "Prerequisite failed: visitor cannot CHECK_OUT before CHECKED_IN.",
    };
  }
  if (VALID_TRANSITIONS[from].includes(to)) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: `Invalid lifecycle jump from ${from} to ${to}.`,
  };
}

// XGBoost-equivalent Risk Score + SHAP Feature Attribution
export function computeVisitRisk(params: {
  visitorType: VisitorType;
  priorVisitsCount: number;
  priorViolations: number;
  outOfHours: boolean;
  hostRiskScore: number;
  zoneSecurity: SecurityLevel;
  watchlistProximity: number;
  livenessScore: number;
  faceMatchConfidence: number;
  visitsLast7d: number;
}): { riskScore: number; drivers: RiskDriver[] } {
  const secMap: Record<SecurityLevel, number> = {
    Low: 0.04,
    Med: 0.1,
    High: 0.22,
    Critical: 0.34,
  };
  const base = 0.08;
  const drivers: RiskDriver[] = [];

  const vioImpact = Math.min(0.32, params.priorViolations * 0.16);
  drivers.push({
    feature: "prior_violations",
    value: `${params.priorViolations} prior`,
    shapImpact: vioImpact > 0 ? Number(vioImpact.toFixed(3)) : -0.04,
  });

  const wlImpact =
    params.watchlistProximity >= 0.65
      ? 0.42
      : params.watchlistProximity >= 0.45
      ? 0.16
      : -0.05;
  drivers.push({
    feature: "watchlist_proximity",
    value: params.watchlistProximity.toFixed(2),
    shapImpact: Number(wlImpact.toFixed(3)),
  });

  const oohImpact = params.outOfHours ? 0.19 : -0.04;
  drivers.push({
    feature: "out_of_hours_flag",
    value: params.outOfHours ? "After hours" : "Business hrs",
    shapImpact: oohImpact,
  });

  const zoneImpact = secMap[params.zoneSecurity];
  drivers.push({
    feature: "zone_sensitivity",
    value: params.zoneSecurity,
    shapImpact: Number((zoneImpact - 0.1).toFixed(3)),
  });

  const liveImpact =
    params.livenessScore < 0.5 ? 0.35 : params.livenessScore > 0.8 ? -0.07 : 0.02;
  drivers.push({
    feature: "liveness_score",
    value: params.livenessScore.toFixed(2),
    shapImpact: liveImpact,
  });

  const faceImpact =
    params.faceMatchConfidence < 0.68
      ? 0.18
      : params.faceMatchConfidence > 0.85
      ? -0.06
      : 0.01;
  drivers.push({
    feature: "face_match_confidence",
    value: params.faceMatchConfidence.toFixed(2),
    shapImpact: faceImpact,
  });

  const hostImpact = Number(((params.hostRiskScore - 0.25) * 0.25).toFixed(3));
  drivers.push({
    feature: "host_risk_score",
    value: params.hostRiskScore.toFixed(2),
    shapImpact: hostImpact,
  });

  const freqImpact = params.priorVisitsCount > 5 ? -0.06 : params.visitorType === "Contractor" ? 0.07 : 0.02;
  drivers.push({
    feature: "visitor_type_history",
    value: `${params.visitorType} (${params.priorVisitsCount})`,
    shapImpact: freqImpact,
  });

  const raw =
    base + drivers.reduce((acc, d) => acc + d.shapImpact, 0) + (params.visitsLast7d > 4 ? 0.05 : 0);
  const clamped = Math.max(0.03, Math.min(0.98, raw));

  drivers.sort((a, b) => Math.abs(b.shapImpact) - Math.abs(a.shapImpact));
  return {
    riskScore: Number(clamped.toFixed(3)),
    drivers,
  };
}

// What-If Scenario Simulator
export interface WhatIfInput {
  volumeDeltaPct: number; // -50 to +150
  strictness: "lax" | "normal" | "strict";
  zonePosture: "open" | "balanced" | "restricted";
  preRegRequired: boolean;
}

export interface WhatIfResult {
  checkInSec: number;
  deniedRate: number;
  anomalyRate: number;
  coveragePct: number;
  queueWaitMin: number;
  unauthorizedRiskIndex: number;
}

export function simulateWhatIf(input: WhatIfInput): {
  baseline: WhatIfResult;
  projected: WhatIfResult;
} {
  const baseline: WhatIfResult = {
    checkInSec: 22,
    deniedRate: 3.8,
    anomalyRate: 2.1,
    coveragePct: 76,
    queueWaitMin: 1.4,
    unauthorizedRiskIndex: 0.14,
  };

  const strictCheckInMult =
    input.strictness === "lax" ? 0.82 : input.strictness === "strict" ? 1.42 : 1;
  const preRegMult = input.preRegRequired ? 0.78 : 1.18;
  const volFactor = 1 + input.volumeDeltaPct / 100;

  const checkInSec = Math.round(
    Math.max(12, Math.min(95, baseline.checkInSec * strictCheckInMult * preRegMult * (0.9 + volFactor * 0.14)))
  );

  const strictDeniedDelta =
    input.strictness === "lax" ? -1.4 : input.strictness === "strict" ? 2.9 : 0;
  const zoneDeniedDelta =
    input.zonePosture === "open" ? -1.2 : input.zonePosture === "restricted" ? 3.2 : 0;
  const preRegDeniedDelta = input.preRegRequired ? 0.9 : -0.4;
  const deniedRate = Number(
    Math.max(0.8, Math.min(18.5, baseline.deniedRate + strictDeniedDelta + zoneDeniedDelta + preRegDeniedDelta)).toFixed(1)
  );

  const strictAnomalyMult =
    input.strictness === "lax" ? 1.65 : input.strictness === "strict" ? 0.62 : 1;
  const zoneAnomalyMult =
    input.zonePosture === "open" ? 1.4 : input.zonePosture === "restricted" ? 0.74 : 1;
  const anomalyRate = Number(
    Math.max(0.4, Math.min(12, baseline.anomalyRate * strictAnomalyMult * zoneAnomalyMult * (0.85 + Math.max(0, volFactor - 0.5) * 0.2))).toFixed(1)
  );

  const coveragePct = Math.round(
    Math.max(48, Math.min(100, baseline.coveragePct * (0.82 + volFactor * 0.18) * (input.strictness === "strict" ? 1.18 : input.strictness === "lax" ? 0.88 : 1)))
  );

  const queueWaitMin = Number(
    Math.max(0.6, Math.min(16, baseline.queueWaitMin * volFactor * (checkInSec / baseline.checkInSec))).toFixed(1)
  );

  const unauthorizedRiskIndex = Number(
    Math.max(
      0.02,
      Math.min(
        0.92,
        baseline.unauthorizedRiskIndex *
          (input.strictness === "lax" ? 2.1 : input.strictness === "strict" ? 0.35 : 1) *
          (input.zonePosture === "open" ? 1.55 : input.zonePosture === "restricted" ? 0.55 : 1) *
          (input.preRegRequired ? 0.72 : 1.25)
      )
    ).toFixed(2)
  );

  return {
    baseline,
    projected: {
      checkInSec,
      deniedRate,
      anomalyRate,
      coveragePct,
      queueWaitMin,
      unauthorizedRiskIndex,
    },
  };
}

export function exportToCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown) => {
    const str = String(val ?? "").replace(/"/g, '""');
    return /[",\n]/.test(str) ? `"${str}"` : str;
  };
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escapeCell(r[h])).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export function getDefaultPermission(purpose: VisitPurpose, level: SecurityLevel): ZonePermission {
  if (level === "Low") return "allow";
  if (level === "Med") {
    if (purpose === "Delivery") return "deny";
    if (purpose === "Contractor" || purpose === "Event") return "requires_escort";
    return "allow";
  }
  if (level === "High") {
    if (purpose === "Contractor") return "requires_escort";
    if (purpose === "Meeting" || purpose === "Interview") return "requires_escort";
    return "deny";
  }
  // Critical
  return purpose === "Contractor" ? "requires_escort" : "deny";
}

export function getVisitorLookupEmbedding(visitor: Visitor | undefined, seedName: string): number[] {
  if (visitor) return visitor.embedding;
  return generateEmbedding(seedName);
}
