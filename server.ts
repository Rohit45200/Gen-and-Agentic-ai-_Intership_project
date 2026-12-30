import "dotenv/config";
import express, { type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { generateSecurityText } from "./server/gemini.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface GenAiLogEntry {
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

const genAiLogs: GenAiLogEntry[] = [];

function recordGenAiLog(
  type: GenAiLogEntry["type"],
  subject: string,
  output: string
): GenAiLogEntry {
  const entry: GenAiLogEntry = {
    id: `GAI-${String(genAiLogs.length + 1001)}`,
    timestamp: new Date().toISOString(),
    type,
    subject,
    wordCount: output.trim().split(/\s+/).filter(Boolean).length,
    output,
    model: "gemini-helium",
  };
  genAiLogs.unshift(entry);
  if (genAiLogs.length > 200) {
    genAiLogs.pop();
  }
  return entry;
}

function handleApiError(res: Response, err: unknown, fallbackLabel: string) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[${fallbackLabel}]`, message);
  const status = /GEMINI_API_KEY|API_KEY_INVALID/i.test(message)
    ? 503
    : /RESOURCE_EXHAUSTED|429/i.test(message)
    ? 429
    : /PERMISSION_DENIED|403/i.test(message)
    ? 403
    : 500;
  res.status(status).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // GenAI Audit Logs
  app.get("/api/genai/logs", (_req: Request, res: Response) => {
    res.json({ logs: genAiLogs });
  });

  // 1. Host Notification (60-100 words)
  app.post("/api/genai/host-notification", async (req: Request, res: Response) => {
    try {
      const { visitorName, company, purpose, hostName, location, arrivalTime, etaMinutes } =
        req.body ?? {};
      const systemInstruction =
        "You draft concise, professional workplace reception notifications sent to employee hosts via SMS or email. Length must be strictly between 60 and 100 words. Never invent details not provided. Return plain text only without markdown headers.";
      const prompt = `Draft a host notification message using only these verified records:
- Host: ${hostName || "Host"}
- Visitor: ${visitorName || "Visitor"} from ${company || "External Organization"}
- Meeting Purpose: ${purpose || "Meeting"}
- Check-in Location: ${location || "Main Lobby Reception"}
- Arrival Time: ${arrivalTime || "Just now"}
- Estimated Walk Time / ETA: ${etaMinutes ?? 3} minutes
Include clear reply options: "1 - Meet now", "2 - Delay 10 mins", or "3 - Send escort". Keep tone friendly, clear, and professional (60-100 words).`;

      const output = await generateSecurityText(systemInstruction, prompt, "minimal");
      const log = recordGenAiLog("host_notification", `${visitorName} → ${hostName}`, output);
      res.json({ text: output, log });
    } catch (err) {
      handleApiError(res, err, "host-notification");
    }
  });

  // 2. Visitor Brief (100-150 words)
  app.post("/api/genai/visitor-brief", async (req: Request, res: Response) => {
    try {
      const { visitorName, company, hostName, hostDept, purpose, zoneName, durationMinutes } =
        req.body ?? {};
      const systemInstruction =
        "You are an enterprise campus concierge drafting a warm, welcoming visitor brief. Length must be strictly between 100 and 150 words. Include only facts provided and standard campus facility directions. Return clean plain text paragraphs.";
      const prompt = `Draft a visitor brief for ${visitorName || "our guest"} from ${company || "Guest Org"}:
(1) Who they are: ${visitorName} (${company})
(2) Who they are meeting: ${hostName || "Assigned Host"}, ${hostDept || "Campus Operations"}
(3) Meeting purpose: ${purpose || "Scheduled Visit"}
(4) Destination & wayfinding: ${zoneName || "Building A, Floor 2"} (past Turnstile B via East Elevators)
(5) Facilities: Guest Wi-Fi "Campus-Guest" (code on badge), restrooms beside elevators, Atrium Cafe on Ground Floor
(6) Expected duration: ${durationMinutes ?? 60} minutes
(7) Emergency & Reception desk contact: Extension 4400
Length: 100-150 words.`;

      const output = await generateSecurityText(systemInstruction, prompt, "minimal");
      const log = recordGenAiLog("visitor_brief", `${visitorName} (${company})`, output);
      res.json({ text: output, log });
    } catch (err) {
      handleApiError(res, err, "visitor-brief");
    }
  });

  // 3. Anomaly Explanation (strictly 3 lines)
  app.post("/api/genai/anomaly-explanation", async (req: Request, res: Response) => {
    try {
      const { anomaly } = req.body ?? {};
      const systemInstruction =
        "You are a senior physical security analyst. Explain each access anomaly in strictly 3 concise lines labeled:\n1. What happened:\n2. Likely cause:\n3. Recommended action:\nCite the exact visitor, badge, zone, and score provided. Do not add extra sections or markdown bolding.";
      const prompt = `Explain this flagged access anomaly for the Security Operations Center:
- Anomaly ID: ${anomaly?.id}
- Rule Type: ${anomaly?.type}
- Severity: ${anomaly?.severity}
- Visitor: ${anomaly?.visitorName} (${anomaly?.company || "Unknown"})
- Zone: ${anomaly?.zoneName} (${anomaly?.securityLevel || "Standard"})
- Timestamp: ${anomaly?.timestamp}
- Anomaly Score: ${anomaly?.combinedScore} (Rule: ${anomaly?.ruleScore}, IsolationForest: ${anomaly?.iforestScore})
- Event Details: ${anomaly?.description}`;

      const output = await generateSecurityText(systemInstruction, prompt, "low");
      const log = recordGenAiLog(
        "anomaly_explanation",
        `${anomaly?.id} · ${anomaly?.type}`,
        output
      );
      res.json({ text: output, log });
    } catch (err) {
      handleApiError(res, err, "anomaly-explanation");
    }
  });

  // 4. Daily Security Briefing (~300 words)
  app.post("/api/genai/daily-briefing", async (req: Request, res: Response) => {
    try {
      const { stats } = req.body ?? {};
      const systemInstruction =
        "You are a corporate campus security director writing a concise executive daily security briefing (approx. 300 words) for the Facility Manager. Cite ONLY the exact names, zones, and figures provided. Use clear numbered headings (1 through 7). Return clean readable prose without filler.";
      const prompt = `Generate today's Daily Security Briefing (~300 words) from these verified campus logs:
1. Visitor Volume & Trend: ${JSON.stringify(stats?.volume ?? {})}
2. Top Hosts by Visits: ${JSON.stringify(stats?.topHosts ?? [])}
3. Top Visit Purposes: ${JSON.stringify(stats?.topPurposes ?? [])}
4. Top Access Anomalies (up to 5): ${JSON.stringify(stats?.topAnomalies ?? [])}
5. Watchlist Hits: ${JSON.stringify(stats?.watchlistHits ?? [])}
6. Denied Access Events: ${stats?.deniedCount ?? 0} denials (Avg check-in: ${stats?.avgCheckInSec ?? 22}s vs 145s manual baseline)
7. Provide exactly 3 concrete recommended actions for tomorrow morning's shift briefing.`;

      const output = await generateSecurityText(systemInstruction, prompt, "low");
      const log = recordGenAiLog("daily_briefing", `Daily Briefing · ${stats?.date || "Today"}`, output);
      res.json({ text: output, log });
    } catch (err) {
      handleApiError(res, err, "daily-briefing");
    }
  });

  // 5. Monthly Security Analytics Narrative (~500 words)
  app.post("/api/genai/monthly-narrative", async (req: Request, res: Response) => {
    try {
      const { summary } = req.body ?? {};
      const systemInstruction =
        "You are the Director of Physical Security preparing a formal Monthly Security Analytics Narrative (~500 words) for executive leadership. Cite exact metrics provided across all 8 required sections. Never invent data points. Keep language crisp, analytical, and actionable.";
      const prompt = `Generate a Monthly Security Analytics Narrative (~500 words) covering:
1. Visitor volume & 30-day trend: ${JSON.stringify(summary?.volume ?? {})}
2. Peak arrival days & hours: ${JSON.stringify(summary?.peakHours ?? {})}
3. Host engagement: ${JSON.stringify(summary?.hostEngagement ?? [])}
4. Zone access patterns & denials: ${JSON.stringify(summary?.zonePatterns ?? [])}
5. Security incident summary: ${JSON.stringify(summary?.incidents ?? {})}
6. Top recurring anomalies: ${JSON.stringify(summary?.topAnomalies ?? [])}
7. Model performance & risk trends: ${JSON.stringify(summary?.modelMetrics ?? {})}
8. Exactly 3 strategic recommendations for next quarter.`;

      const output = await generateSecurityText(systemInstruction, prompt, "medium");
      const log = recordGenAiLog(
        "monthly_narrative",
        `Monthly Narrative · ${summary?.period || "Last 30 Days"}`,
        output
      );
      res.json({ text: output, log });
    } catch (err) {
      handleApiError(res, err, "monthly-narrative");
    }
  });

  // 6. What-If Simulator Explanation
  app.post("/api/genai/whatif-explanation", async (req: Request, res: Response) => {
    try {
      const { scenario, baseline, projected } = req.body ?? {};
      const systemInstruction =
        "You explain physical security capacity simulations for facility managers in 90-130 words. Start directly with the impact summary, cite exact delta values provided, name the main drivers, and highlight operational risks to watch out for. Plain text only.";
      const prompt = `Explain this What-If scenario simulation:
Inputs:
- Visitor volume delta: ${scenario?.volumeDeltaPct}%
- Security strictness: ${scenario?.strictness}
- Zone permission posture: ${scenario?.zonePosture}
- Pre-registration required: ${scenario?.preRegRequired ? "Yes" : "No"}

Baseline -> Projected:
- Avg check-in time: ${baseline?.checkInSec}s -> ${projected?.checkInSec}s
- Denied access rate: ${baseline?.deniedRate}% -> ${projected?.deniedRate}%
- Anomaly rate: ${baseline?.anomalyRate}% -> ${projected?.anomalyRate}%
- Security coverage load: ${baseline?.coveragePct}% -> ${projected?.coveragePct}%
- Queue peak wait: ${baseline?.queueWaitMin} min -> ${projected?.queueWaitMin} min

Format clearly covering: check-in change, denied access change, main drivers, and risks to watch out for.`;

      const output = await generateSecurityText(systemInstruction, prompt, "minimal");
      const log = recordGenAiLog(
        "whatif_explanation",
        `Vol ${scenario?.volumeDeltaPct > 0 ? "+" : ""}${scenario?.volumeDeltaPct}% · ${scenario?.strictness}`,
        output
      );
      res.json({ text: output, log });
    } catch (err) {
      handleApiError(res, err, "whatif-explanation");
    }
  });

  // Mount Vite middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    console.log(`Gatehouse server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
