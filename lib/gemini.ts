import { buildGeminiPrompt } from "./prompt";

export interface GeminiImageInput {
  imageBuffer: Buffer;
  mimeType: string;
  productDetails?: string | null;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callGeminiOnce(input: GeminiImageInput, apiKey: string): Promise<string> {
  // Default: gemini-2.5-flash now returns 404 "no longer available to new
  // users" (Google's suggested replacement is gemini-3.5-flash-lite, verified
  // working 2026-12-15). Override any time via GEMINI_MODEL.
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: buildGeminiPrompt(input.productDetails) },
            {
              inline_data: {
                mime_type: input.mimeType,
                data: input.imageBuffer.toString("base64"),
              },
            },
          ],
        },
      ],
      // Only maxOutputTokens — mirrors the n8n node; everything else stays at model defaults.
      generationConfig: { maxOutputTokens: 8000 },
    }),
    signal: AbortSignal.timeout(50_000),
  });

  const rawText = await res.text();
  if (!res.ok) {
    const err = new Error(
      `Gemini request failed (${res.status}): ${rawText.slice(0, 300)}`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  let data: GeminiResponse;
  try {
    data = JSON.parse(rawText) as GeminiResponse;
  } catch {
    throw new Error("Gemini returned a non-JSON response");
  }

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!text) {
    throw new Error("Gemini returned no text content (empty candidates)");
  }
  return text;
}

/**
 * Analyse a product image with Gemini and return the raw model text.
 * Retries exactly once on 429 / 5xx / network errors (Vercel time budget).
 */
export async function callGemini(input: GeminiImageInput): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  try {
    return await callGeminiOnce(input, apiKey);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const retryable =
      status === 429 ||
      (typeof status === "number" && status >= 500) ||
      status === undefined; // network parse/timeout errors have no HTTP status
    if (!retryable) throw err;
    await sleep(1000);
    return callGeminiOnce(input, apiKey);
  }
}
