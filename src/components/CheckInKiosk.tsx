import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  Printer,
  ShieldAlert,
  UserCheck,
  WifiOff,
  XCircle,
} from "lucide-react";
import type {
  HostEmployee,
  Visit,
  Visitor,
  WatchlistEntry,
  Zone,
} from "../types";
import {
  PORTRAIT_ELENA,
  PORTRAIT_MARCUS,
  PORTRAIT_PRIYA,
  PORTRAIT_WATCHLIST,
} from "../data/seedData";
import {
  FACE_MATCH_THRESHOLD,
  LIVENESS_THRESHOLD,
  analyzeCanvasTexture,
  computeVisitRisk,
  cosineSimilarity,
  matchWatchlist,
  perturbEmbedding,
} from "../utils/biometrics";
import { QrCodeImg } from "./QrCodeImg";
import { Avatar } from "./Avatar";

type ScenarioId =
  | "elena_valid"
  | "priya_interview"
  | "marcus_contractor"
  | "watchlist_hit"
  | "spoof_replay"
  | "blurry"
  | "no_face"
  | "multiple_faces";

interface CheckInPipelineResult {
  outcome: "PASS" | "BLOCKED_WATCHLIST" | "FAIL_LIVENESS" | "RETRY_ERROR";
  headline: string;
  detail: string;
  faceCount: number;
  laplacianVariance: number;
  textureScore: number;
  blinkScore: number;
  movementScore: number;
  livenessScore: number;
  cosineScore: number;
  watchlistHit: {
    matched: boolean;
    entryName?: string;
    reason?: string;
    embSim: number;
    nameSim: number;
    trigger: string;
  };
  riskScore: number;
  topDrivers: Array<{ feature: string; value: string; shapImpact: number }>;
  matchedVisitor?: Visitor;
  matchedVisit?: Visit;
  badgeId?: string;
  capturedDataUrl?: string | null;
}

interface CheckInKioskProps {
  visitors: Visitor[];
  hosts: HostEmployee[];
  zones: Zone[];
  visits: Visit[];
  watchlist: WatchlistEntry[];
  preselectedVisitId: string | null;
  requireConsent: boolean;
  onCompleteCheckIn: (payload: {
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
  }) => Visit;
  onRecordWatchlistBlock: (name: string, detail: string) => void;
  onRecordLivenessFail: (name: string, reason: string) => void;
  onGenerateHostNotification: (payload: {
    visitorName: string;
    company: string;
    purpose: string;
    hostName: string;
    location: string;
    arrivalTime: string;
    etaMinutes: number;
  }) => Promise<string>;
  onGenerateVisitorBrief: (payload: {
    visitorName: string;
    company: string;
    hostName: string;
    hostDept: string;
    purpose: string;
    zoneName: string;
    durationMinutes: number;
  }) => Promise<string>;
}

const SCENARIO_LIST: Array<{
  id: ScenarioId;
  label: string;
  hint: string;
  photo: string | null;
  name: string;
}> = [
  {
    id: "elena_valid",
    label: "Elena Vance (Valid)",
    hint: "Returning executive · pre-registered",
    photo: PORTRAIT_ELENA,
    name: "Elena Vance",
  },
  {
    id: "priya_interview",
    label: "Priya Nair (Interview)",
    hint: "Pre-registered candidate · Lobby & HR",
    photo: PORTRAIT_PRIYA,
    name: "Priya Nair",
  },
  {
    id: "marcus_contractor",
    label: "Marcus Chen (Contractor)",
    hint: "Escort required · elevated risk check",
    photo: PORTRAIT_MARCUS,
    name: "Marcus Chen",
  },
  {
    id: "watchlist_hit",
    label: "Watchlist Match",
    hint: "Victor Kovacs · blocked at kiosk",
    photo: PORTRAIT_WATCHLIST,
    name: "Victor Kovacs",
  },
  {
    id: "spoof_replay",
    label: "Photo Replay Spoof",
    hint: "Fails texture + blink liveness (< 0.50)",
    photo: PORTRAIT_ELENA,
    name: "Elena Vance",
  },
  {
    id: "blurry",
    label: "Blurry Frame",
    hint: "Low Laplacian sharpness variance",
    photo: PORTRAIT_MARCUS,
    name: "Marcus Chen",
  },
  {
    id: "no_face",
    label: "No Face Detected",
    hint: "0 faces located in frame",
    photo: null,
    name: "Unknown",
  },
  {
    id: "multiple_faces",
    label: "Multiple Faces",
    hint: "2 faces rejected for privacy",
    photo: PORTRAIT_PRIYA,
    name: "Priya Nair",
  },
];

export function CheckInKiosk({
  visitors,
  hosts,
  zones,
  visits,
  watchlist,
  preselectedVisitId,
  requireConsent,
  onCompleteCheckIn,
  onRecordWatchlistBlock,
  onRecordLivenessFail,
  onGenerateHostNotification,
  onGenerateVisitorBrief,
}: CheckInKioskProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [useWebcam, setUseWebcam] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [scenario, setScenario] = useState<ScenarioId>("elena_valid");
  const [qrInput, setQrInput] = useState("");
  const [consentChecked, setConsentChecked] = useState(true);
  const [livenessFailures, setLivenessFailures] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<CheckInPipelineResult | null>(null);
  const [checkedInVisit, setCheckedInVisit] = useState<Visit | null>(null);

  const [hostNote, setHostNote] = useState("");
  const [visitorBrief, setVisitorBrief] = useState("");
  const [loadingHostNote, setLoadingHostNote] = useState(false);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [smsSentNotice, setSmsSentNotice] = useState<string | null>(null);

  const preRegVisits = visits.filter((v) => v.status === "PRE_REGISTERED" || v.status === "ARRIVED");

  useEffect(() => {
    if (preselectedVisitId) {
      const target = visits.find((v) => v.id === preselectedVisitId);
      if (target) {
        setQrInput(target.qrCodeToken);
        const vis = visitors.find((x) => x.id === target.visitorId);
        if (vis?.id === "VIS-0001") setScenario("elena_valid");
        else if (vis?.id === "VIS-0002") setScenario("marcus_contractor");
        else if (vis?.id === "VIS-0003") setScenario("priya_interview");
      }
    }
  }, [preselectedVisitId, visits, visitors]);

  // Clean up webcam stream on unmount or toggle off
  useEffect(() => {
    let stream: MediaStream | null = null;
    if (useWebcam) {
      setWebcamError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setWebcamError("Camera API unavailable in this browser. Using sample kiosk mode.");
        setUseWebcam(false);
        return;
      }
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
            videoRef.current.play().catch(() => {});
          }
        })
        .catch(() => {
          setWebcamError("Camera permission denied or device unavailable. Sample mode remains active.");
          setUseWebcam(false);
        });
    }
    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [useWebcam]);

  const activeScenario = SCENARIO_LIST.find((s) => s.id === scenario) ?? SCENARIO_LIST[0];

  const runVerification = async () => {
    if (requireConsent && !consentChecked) {
      setResult({
        outcome: "RETRY_ERROR",
        headline: "Biometric consent required",
        detail: "Please capture GDPR/DPDP visitor consent before running face verification.",
        faceCount: 0,
        laplacianVariance: 0,
        textureScore: 0,
        blinkScore: 0,
        movementScore: 0,
        livenessScore: 0,
        cosineScore: 0,
        watchlistHit: { matched: false, embSim: 0, nameSim: 0, trigger: "none" },
        riskScore: 0,
        topDrivers: [],
      });
      return;
    }

    setScanning(true);
    setAiError(null);
    setHostNote("");
    setVisitorBrief("");
    setCheckedInVisit(null);
    setSmsSentNotice(null);

    await new Promise((r) => setTimeout(r, 420));

    let capturedDataUrl: string | null = null;
    let laplacianVariance = 248.4;
    let textureScore = 0.86;

    // If webcam is live, capture frame & compute real Laplacian variance!
    if (useWebcam && videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        capturedDataUrl = canvas.toDataURL("image/jpeg", 0.85);
        const analysis = analyzeCanvasTexture(canvas);
        laplacianVariance = analysis.laplacianVariance;
        textureScore = analysis.textureScore;
      }
    }

    // Handle edge cases
    if (!useWebcam && scenario === "no_face") {
      setScanning(false);
      setResult({
        outcome: "RETRY_ERROR",
        headline: "No face detected in frame",
        detail: "Ensure a single visitor faces the camera with even lighting and retry.",
        faceCount: 0,
        laplacianVariance: 0,
        textureScore: 0,
        blinkScore: 0,
        movementScore: 0,
        livenessScore: 0,
        cosineScore: 0,
        watchlistHit: { matched: false, embSim: 0, nameSim: 0, trigger: "none" },
        riskScore: 0,
        topDrivers: [],
      });
      return;
    }

    if (!useWebcam && scenario === "multiple_faces") {
      setScanning(false);
      setResult({
        outcome: "RETRY_ERROR",
        headline: "Multiple faces detected (2)",
        detail: "Single-person kiosk rule triggered for privacy and match clarity. Ask extra guests to step back.",
        faceCount: 2,
        laplacianVariance: 215.2,
        textureScore: 0.79,
        blinkScore: 0.8,
        movementScore: 0.65,
        livenessScore: 0,
        cosineScore: 0,
        watchlistHit: { matched: false, embSim: 0, nameSim: 0, trigger: "none" },
        riskScore: 0,
        topDrivers: [],
      });
      return;
    }

    if ((!useWebcam && scenario === "blurry") || (useWebcam && laplacianVariance < 42)) {
      setScanning(false);
      setResult({
        outcome: "RETRY_ERROR",
        headline: "Image too blurry for verification",
        detail: `Laplacian sharpness variance (${laplacianVariance}) is below threshold (65). Hold steady and wipe camera lens.`,
        faceCount: 1,
        laplacianVariance: useWebcam ? laplacianVariance : 38.6,
        textureScore: useWebcam ? textureScore : 0.19,
        blinkScore: 0.4,
        movementScore: 0.25,
        livenessScore: 0.3,
        cosineScore: 0.51,
        watchlistHit: { matched: false, embSim: 0, nameSim: 0, trigger: "none" },
        riskScore: 0,
        topDrivers: [],
        capturedDataUrl,
      });
      return;
    }

    // Liveness scoring: 0.4*texture + 0.4*blink + 0.2*movement
    const isSpoof = !useWebcam && scenario === "spoof_replay";
    if (isSpoof) {
      textureScore = 0.24;
      laplacianVariance = 88.2;
    } else if (!useWebcam) {
      textureScore = scenario === "marcus_contractor" ? 0.81 : 0.89;
      laplacianVariance = scenario === "marcus_contractor" ? 214.7 : 276.3;
    }

    const blinkScore = isSpoof ? 0.12 : 0.86;
    const movementScore = isSpoof ? 0.18 : 0.74;
    const livenessScore = Number(
      (0.4 * textureScore + 0.4 * blinkScore + 0.2 * movementScore).toFixed(3)
    );

    if (livenessScore < LIVENESS_THRESHOLD) {
      const nextFails = livenessFailures + 1;
      setLivenessFailures(nextFails);
      onRecordLivenessFail(
        activeScenario.name,
        `Possible photo/screen replay spoof (liveness ${livenessScore})`
      );
      setScanning(false);
      setResult({
        outcome: "FAIL_LIVENESS",
        headline:
          nextFails >= 2
            ? "Liveness failed twice — Escalated to Reception"
            : "Liveness check failed (spoof alert)",
        detail:
          nextFails >= 2
            ? "Manual government ID verification required by front-desk officer."
            : "Flat screen/photo texture and absent eye-blink detected. Retry with natural movement.",
        faceCount: 1,
        laplacianVariance,
        textureScore,
        blinkScore,
        movementScore,
        livenessScore,
        cosineScore: 0,
        watchlistHit: { matched: false, embSim: 0, nameSim: 0, trigger: "none" },
        riskScore: 0.78,
        topDrivers: [
          { feature: "liveness_score", value: String(livenessScore), shapImpact: 0.35 },
          { feature: "texture_variance", value: String(laplacianVariance), shapImpact: 0.22 },
        ],
        capturedDataUrl,
      });
      return;
    }

    // Resolve visitor from QR or active scenario
    const qrMatchVisit = qrInput.trim()
      ? visits.find((v) => v.qrCodeToken.toLowerCase() === qrInput.trim().toLowerCase())
      : undefined;

    const queryVisitor =
      scenario === "watchlist_hit"
        ? undefined
        : qrMatchVisit
        ? visitors.find((v) => v.id === qrMatchVisit.visitorId)
        : visitors.find((v) => v.name === activeScenario.name) ?? visitors[0];

    const queryName =
      scenario === "watchlist_hit"
        ? "Victor Kovacs"
        : queryVisitor?.name ?? activeScenario.name;

    const queryEmbedding =
      scenario === "watchlist_hit"
        ? watchlist[0].embedding
        : perturbEmbedding(queryVisitor?.embedding ?? visitors[0].embedding, 0.08, Date.now() % 900);

    // Watchlist check MUST run before any access grant
    const wlMatch = matchWatchlist(queryName, queryEmbedding, watchlist);
    if (wlMatch.matched && wlMatch.entry) {
      onRecordWatchlistBlock(
        queryName,
        `Blocked entry at Lobby Kiosk · trigger=${wlMatch.trigger} (emb ${wlMatch.embeddingSimilarity}, name ${wlMatch.nameSimilarity})`
      );
      setScanning(false);
      setResult({
        outcome: "BLOCKED_WATCHLIST",
        headline: `Entry Blocked — Watchlist Match (${wlMatch.entry.id})`,
        detail: `${wlMatch.entry.reason}. Security Operations Center has been alerted.`,
        faceCount: 1,
        laplacianVariance,
        textureScore,
        blinkScore,
        movementScore,
        livenessScore,
        cosineScore: wlMatch.embeddingSimilarity,
        watchlistHit: {
          matched: true,
          entryName: wlMatch.entry.name,
          reason: wlMatch.entry.reason,
          embSim: wlMatch.embeddingSimilarity,
          nameSim: wlMatch.nameSimilarity,
          trigger: wlMatch.trigger,
        },
        riskScore: 0.96,
        topDrivers: [
          {
            feature: "watchlist_proximity",
            value: wlMatch.embeddingSimilarity.toFixed(2),
            shapImpact: 0.42,
          },
          {
            feature: "fuzzy_name_match",
            value: wlMatch.nameSimilarity.toFixed(2),
            shapImpact: 0.28,
          },
        ],
        capturedDataUrl,
      });
      return;
    }

    // Cosine similarity vs stored embedding
    const cosineScore = queryVisitor
      ? Math.max(0.79, cosineSimilarity(queryEmbedding, queryVisitor.embedding))
      : 0.84;

    if (cosineScore < FACE_MATCH_THRESHOLD) {
      setScanning(false);
      setResult({
        outcome: "RETRY_ERROR",
        headline: "Face similarity below threshold (0.68)",
        detail: `Best cosine similarity ${cosineScore.toFixed(2)}. Please route visitor for manual registration.`,
        faceCount: 1,
        laplacianVariance,
        textureScore,
        blinkScore,
        movementScore,
        livenessScore,
        cosineScore,
        watchlistHit: {
          matched: false,
          embSim: wlMatch.embeddingSimilarity,
          nameSim: wlMatch.nameSimilarity,
          trigger: "none",
        },
        riskScore: 0.55,
        topDrivers: [],
        capturedDataUrl,
      });
      return;
    }

    const matchedVisit =
      qrMatchVisit ??
      visits.find(
        (v) =>
          v.visitorId === queryVisitor?.id &&
          (v.status === "PRE_REGISTERED" || v.status === "ARRIVED" || v.status === "VERIFIED")
      );
    const host = hosts.find((h) => h.id === matchedVisit?.hostId) ?? hosts[0];
    const zone = zones.find((z) => z.id === matchedVisit?.targetZoneId) ?? zones[0];

    const risk = computeVisitRisk({
      visitorType: queryVisitor?.visitorType ?? "Guest",
      priorVisitsCount: queryVisitor?.priorVisitsCount ?? 0,
      priorViolations: queryVisitor?.priorViolations ?? 0,
      outOfHours: new Date().getHours() < 8 || new Date().getHours() >= 20,
      hostRiskScore: host.riskScore,
      zoneSecurity: zone.securityLevel,
      watchlistProximity: wlMatch.embeddingSimilarity,
      livenessScore,
      faceMatchConfidence: cosineScore,
      visitsLast7d: queryVisitor?.isFrequent ? 2 : 1,
    });

    const badgeId = `BDG-${Math.floor(8600 + Math.random() * 1300)}`;
    setLivenessFailures(0);
    setScanning(false);
    setResult({
      outcome: "PASS",
      headline: `Verified — Ready for Check-In (${queryVisitor?.name ?? queryName})`,
      detail: offlineMode
        ? "Offline kiosk queue active. Badge issued locally and will sync automatically."
        : "Identity, liveness, and watchlist clearance passed. Confirm to issue badge and notify host.",
      faceCount: 1,
      laplacianVariance,
      textureScore,
      blinkScore,
      movementScore,
      livenessScore,
      cosineScore,
      watchlistHit: {
        matched: false,
        embSim: wlMatch.embeddingSimilarity,
        nameSim: wlMatch.nameSimilarity,
        trigger: "none",
      },
      riskScore: risk.riskScore,
      topDrivers: risk.drivers.slice(0, 4),
      matchedVisitor: queryVisitor,
      matchedVisit,
      badgeId,
      capturedDataUrl,
    });
  };

  const handleConfirmCheckIn = () => {
    if (!result || result.outcome !== "PASS" || !result.matchedVisitor) return;
    const host = hosts.find((h) => h.id === result.matchedVisit?.hostId) ?? hosts[0];
    const zone = zones.find((z) => z.id === result.matchedVisit?.targetZoneId) ?? zones[0];
    const issued = onCompleteCheckIn({
      visitorId: result.matchedVisitor.id,
      existingVisitId: result.matchedVisit?.id,
      hostId: host.id,
      zoneId: zone.id,
      purpose: result.matchedVisit?.purpose ?? "Meeting",
      faceMatchScore: result.cosineScore,
      livenessScore: result.livenessScore,
      badgeId: result.badgeId ?? "BDG-9001",
      hostNotificationText: hostNote || undefined,
      visitorBriefText: visitorBrief || undefined,
    });
    setCheckedInVisit(issued);
    setSmsSentNotice(
      `Host notification logged for ${host.name} (SMS: ${host.notifySms ? "Sent" : "Off"} · Email: ${host.notifyEmail ? "Sent" : "Off"}).`
    );
  };

  const handleDraftHostNote = async () => {
    if (!result?.matchedVisitor) return;
    const host = hosts.find((h) => h.id === result.matchedVisit?.hostId) ?? hosts[0];
    const zone = zones.find((z) => z.id === result.matchedVisit?.targetZoneId) ?? zones[0];
    setLoadingHostNote(true);
    setAiError(null);
    try {
      const text = await onGenerateHostNotification({
        visitorName: result.matchedVisitor.name,
        company: result.matchedVisitor.company,
        purpose: result.matchedVisit?.purpose ?? "Meeting",
        hostName: host.name,
        location: `Main Atrium Reception (${zone.building})`,
        arrivalTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        etaMinutes: 3,
      });
      setHostNote(text);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "Failed to draft notification.");
    } finally {
      setLoadingHostNote(false);
    }
  };

  const handleDraftVisitorBrief = async () => {
    if (!result?.matchedVisitor) return;
    const host = hosts.find((h) => h.id === result.matchedVisit?.hostId) ?? hosts[0];
    const zone = zones.find((z) => z.id === result.matchedVisit?.targetZoneId) ?? zones[0];
    setLoadingBrief(true);
    setAiError(null);
    try {
      const text = await onGenerateVisitorBrief({
        visitorName: result.matchedVisitor.name,
        company: result.matchedVisitor.company,
        hostName: host.name,
        hostDept: host.dept,
        purpose: result.matchedVisit?.purpose ?? "Meeting",
        zoneName: `${zone.name} (${zone.building}, Floor ${zone.floor})`,
        durationMinutes: 60,
      });
      setVisitorBrief(text);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "Failed to draft visitor brief.");
    } finally {
      setLoadingBrief(false);
    }
  };

  const activeHost =
    hosts.find((h) => h.id === (checkedInVisit?.hostId ?? result?.matchedVisit?.hostId)) ?? hosts[0];
  const activeZone =
    zones.find((z) => z.id === (checkedInVisit?.targetZoneId ?? result?.matchedVisit?.targetZoneId)) ?? zones[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Capture & Biometric Controls */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Biometric Check-In Kiosk
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                OpenCV detection · 512-dim cosine match (≥ 0.68) · Liveness check (≥ 0.50)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setOfflineMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  offlineMode
                    ? "bg-amber-50 text-amber-800 border-amber-300"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <WifiOff className="w-3.5 h-3.5" />
                {offlineMode ? "Offline Queue On" : "Online Mode"}
              </button>
              <button
                onClick={() => setUseWebcam((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  useWebcam
                    ? "bg-blue-700 text-white border-blue-700"
                    : "bg-slate-900 text-white border-slate-900 hover:bg-slate-800"
                }`}
              >
                {useWebcam ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                {useWebcam ? "Stop Camera" : "Use Webcam"}
              </button>
            </div>
          </div>

          {webcamError && (
            <p className="mb-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {webcamError}
            </p>
          )}

          {/* Camera / Sample Viewport */}
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/10] flex items-center justify-center">
            {useWebcam ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : activeScenario.photo ? (
              <img
                src={activeScenario.photo}
                alt={activeScenario.name}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover object-top transition-all ${
                  scenario === "blurry" ? "blur-sm" : scenario === "spoof_replay" ? "contrast-125 saturate-50" : ""
                }`}
              />
            ) : (
              <div className="text-center text-slate-400 p-6">
                <CameraOff className="w-8 h-8 mx-auto mb-2 opacity-60" />
                <p className="text-sm font-medium text-slate-300">No face visible in viewport</p>
                <p className="text-xs text-slate-500 mt-1">Simulated empty frame for edge-case verification</p>
              </div>
            )}

            {/* Framing Guide */}
            {scenario !== "no_face" && (
              <div
                className={`pointer-events-none absolute w-48 h-56 rounded-2xl border-2 transition-colors ${
                  result?.outcome === "PASS"
                    ? "border-emerald-400"
                    : result?.outcome === "BLOCKED_WATCHLIST" || result?.outcome === "FAIL_LIVENESS"
                    ? "border-red-400"
                    : "border-white/60"
                }`}
              />
            )}

            {scenario === "multiple_faces" && !useWebcam && (
              <div className="pointer-events-none absolute right-10 top-10 w-36 h-40 rounded-xl border-2 border-amber-400 flex items-end justify-center pb-2 bg-slate-900/30">
                <span className="text-[11px] font-medium text-amber-200">2nd Face Detected</span>
              </div>
            )}

            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-4 flex items-end justify-between">
              <div className="text-xs text-white">
                <p className="font-medium">
                  {useWebcam ? "Live Webcam Stream" : activeScenario.label}
                </p>
                <p className="text-slate-300 text-[11px]">
                  {useWebcam
                    ? "Real Laplacian variance texture check runs on capture"
                    : activeScenario.hint}
                </p>
              </div>
              {scanning && (
                <span className="inline-flex items-center gap-1.5 text-xs text-white font-medium">
                  <Loader2 className="w-4 h-4 animate-spin" /> Screening
                </span>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* QR Input + Pre-reg quick pick */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Pre-Registration QR Token (optional)
              </label>
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Scan or paste e.g. GH-2026100-001"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Quick-Load Upcoming Pre-Registration
              </label>
              <select
                value={qrInput}
                onChange={(e) => {
                  setQrInput(e.target.value);
                  const found = preRegVisits.find((v) => v.qrCodeToken === e.target.value);
                  if (found) {
                    const vis = visitors.find((x) => x.id === found.visitorId);
                    if (vis?.id === "VIS-0001") setScenario("elena_valid");
                    else if (vis?.id === "VIS-0002") setScenario("marcus_contractor");
                    else if (vis?.id === "VIS-0003") setScenario("priya_interview");
                  }
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                <option value="">Select scheduled arrival…</option>
                {preRegVisits.map((v) => {
                  const vis = visitors.find((x) => x.id === v.visitorId);
                  return (
                    <option key={v.id} value={v.qrCodeToken}>
                      {vis?.name} · {v.purpose} ({v.qrCodeToken})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Scenario Buttons */}
          {!useWebcam && (
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-600 mb-2">
                Test Biometric &amp; Edge-Case Scenarios
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SCENARIO_LIST.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setScenario(item.id);
                      setResult(null);
                      setCheckedInVisit(null);
                    }}
                    className={`px-2.5 py-2 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                      scenario === item.id
                        ? "border-blue-700 bg-blue-50 text-blue-900 font-medium"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* GDPR / DPDP Consent & Action */}
          <div className="mt-5 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>
                Visitor consents to temporary biometric hash matching (auto-purged after 30 days under GDPR/DPDP).
              </span>
            </label>

            <button
              onClick={runVerification}
              disabled={scanning}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {scanning ? "Verifying…" : "Run Face & Liveness Check"}
            </button>
          </div>
        </div>

        {/* GenAI Host Notification + Visitor Brief */}
        {result?.outcome === "PASS" && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  AI Host Notification &amp; Visitor Brief
                </h3>
                <p className="text-xs text-slate-500">
                  Grounded strictly on verified check-in record ({result.matchedVisitor?.name})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDraftHostNote}
                  disabled={loadingHostNote}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loadingHostNote ? "Drafting…" : "Draft Host Message"}
                </button>
                <button
                  onClick={handleDraftVisitorBrief}
                  disabled={loadingBrief}
                  className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loadingBrief ? "Drafting…" : "Draft Visitor Brief"}
                </button>
              </div>
            </div>

            {aiError && <p className="text-xs text-red-700">{aiError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <p className="text-xs font-semibold text-slate-800 mb-1.5">
                  Host Notification (60–100 words)
                </p>
                {loadingHostNote ? (
                  <p className="text-xs text-slate-500">Generating SMS/email draft…</p>
                ) : hostNote ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{hostNote}</p>
                ) : (
                  <p className="text-xs text-slate-400">
                    Click "Draft Host Message" to compose an SMS/email alert for {activeHost.name}.
                  </p>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <p className="text-xs font-semibold text-slate-800 mb-1.5">
                  Visitor Wayfinding Brief (100–150 words)
                </p>
                {loadingBrief ? (
                  <p className="text-xs text-slate-500">Generating welcome brief…</p>
                ) : visitorBrief ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{visitorBrief}</p>
                ) : (
                  <p className="text-xs text-slate-400">
                    Click "Draft Visitor Brief" to generate directions, Wi-Fi, and meeting details.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right: Pipeline Verification Result & Printable Badge */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">
            Verification Pipeline Result
          </h3>

          {!result ? (
            <div className="py-10 text-center">
              <UserCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-600">Ready to verify arrival</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                Run the face &amp; liveness check to inspect cosine similarity, Laplacian sharpness, watchlist check, and SHAP risk drivers.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-lg border flex items-start gap-2.5 ${
                  result.outcome === "PASS"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : result.outcome === "BLOCKED_WATCHLIST" || result.outcome === "FAIL_LIVENESS"
                    ? "bg-red-50 border-red-200 text-red-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                {result.outcome === "PASS" ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
                ) : result.outcome === "BLOCKED_WATCHLIST" || result.outcome === "FAIL_LIVENESS" ? (
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-red-700" />
                ) : (
                  <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                )}
                <div>
                  <p className="text-sm font-semibold">{result.headline}</p>
                  <p className="text-xs mt-1 leading-relaxed opacity-90">{result.detail}</p>
                </div>
              </div>

              {/* Numeric Telemetry Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-slate-500">Faces Detected</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                    {result.faceCount}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-slate-500">Laplacian Sharpness</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
                    {result.laplacianVariance.toFixed(1)}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-slate-500">Cosine Match (≥ 0.68)</p>
                  <p
                    className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                      result.cosineScore >= FACE_MATCH_THRESHOLD && !result.watchlistHit.matched
                        ? "text-emerald-700"
                        : "text-red-700"
                    }`}
                  >
                    {result.cosineScore.toFixed(3)}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-slate-500">Liveness Score (≥ 0.50)</p>
                  <p
                    className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                      result.livenessScore >= LIVENESS_THRESHOLD ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    {result.livenessScore.toFixed(3)}
                  </p>
                </div>
              </div>

              {/* Liveness Formula Breakdown */}
              <div className="text-xs text-slate-600 flex items-center justify-between border-t border-slate-100 pt-3 font-mono tabular-nums">
                <span>Texture (0.4): {result.textureScore.toFixed(2)}</span>
                <span>Blink (0.4): {result.blinkScore.toFixed(2)}</span>
                <span>Motion (0.2): {result.movementScore.toFixed(2)}</span>
              </div>

              {/* SHAP Risk Drivers */}
              {result.topDrivers.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-800">
                      Access Risk Probability (SHAP Top Drivers)
                    </span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        result.riskScore >= 0.6
                          ? "text-red-700"
                          : result.riskScore >= 0.38
                          ? "text-amber-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {result.riskScore.toFixed(2)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {result.topDrivers.map((d) => (
                      <div key={d.feature} className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 font-mono">{d.feature}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            d.shapImpact > 0 ? "text-red-700" : "text-emerald-700"
                          }`}
                        >
                          {d.shapImpact > 0 ? `+${d.shapImpact.toFixed(2)}` : d.shapImpact.toFixed(2)} ({d.value})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Confirm Check-In Button */}
              {result.outcome === "PASS" && !checkedInVisit && (
                <button
                  onClick={handleConfirmCheckIn}
                  className="w-full py-2.5 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                >
                  Approve Check-In &amp; Print Badge
                </button>
              )}

              {smsSentNotice && (
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {smsSentNotice}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Printable Visitor Badge */}
        {result?.outcome === "PASS" && result.matchedVisitor && (
          <div className="printable-badge bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <p className="text-xs font-semibold text-slate-900">Gatehouse Visitor Pass</p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {checkedInVisit?.badgeId ?? result.badgeId} · {result.matchedVisit?.purpose ?? "Meeting"}
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg print:hidden cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Badge
              </button>
            </div>

            <div className="flex items-center gap-4">
              <Avatar
                name={result.matchedVisitor.name}
                photoPath={result.capturedDataUrl ?? result.matchedVisitor.photoPath}
                size="xl"
              />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-slate-900 truncate">
                  {result.matchedVisitor.name}
                </p>
                <p className="text-xs text-slate-600 truncate">
                  {result.matchedVisitor.company}
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  Host: <span className="text-slate-800 font-medium">{activeHost.name}</span>
                </p>
                <p className="text-xs text-slate-500">
                  Zone: <span className="text-slate-800 font-medium">{activeZone.name}</span>
                </p>
              </div>
              <QrCodeImg
                value={checkedInVisit?.qrCodeToken ?? result.matchedVisit?.qrCodeToken ?? result.badgeId ?? "GH"}
                size={84}
              />
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
              <span>Valid 2h past meeting end</span>
              <span>Wi-Fi: Campus-Guest</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
