import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

export async function generateSecurityText(
  systemInstruction: string,
  userPrompt: string,
  thinkingLevel: "minimal" | "low" | "medium" = "low"
): Promise<string> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    input: userPrompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: thinkingLevel },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return text;
}
