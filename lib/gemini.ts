import "server-only";
import { GoogleGenAI, ThinkingLevel, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";

// Server-only Gemini client. The API key never reaches the browser.
const apiKey = process.env.GEMINI_API_KEY;

// Primary model first, then fallbacks used when a model is overloaded (503)
// or rate-limited (429) — common on the free tier.
export const GEMINI_MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
].filter((m, i, arr) => arr.indexOf(m) === i);

let client: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI {
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY missing — add it to .env.local");
  }
  // v1beta is required for the Google Search grounding tool.
  if (!client) client = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  return client;
}

function isRetryable(err: unknown): boolean {
  const msg = String((err as Error)?.message ?? err);
  return /429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|500|INTERNAL|overloaded|high demand/i.test(msg);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CALL_TIMEOUT_MS = 35_000;
const QUOTA_COOLDOWN_MS = 10 * 60_000;
const OVERLOAD_COOLDOWN_MS = 60_000;
// In-memory circuit breaker: model -> timestamp until which it is skipped.
// Kept on globalThis so every API route (separate bundles in dev) shares one breaker.
const g = globalThis as typeof globalThis & { __geminiCooldown?: Map<string, number> };
const cooldownUntil = (g.__geminiCooldown ??= new Map<string, number>());

// Keep latency demo-friendly: Gemini 3.x takes a thinking level, 2.5 takes a token budget.
function thinkingFor(model: string, level: "low" | "minimal") {
  if (model.startsWith("gemini-2.5")) return { thinkingBudget: level === "minimal" ? 0 : 1024 };
  return { thinkingLevel: level === "minimal" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW };
}

// generateContent with retry + model fallback. Returns the response and the model that answered.
export async function generate(
  params: Omit<GenerateContentParameters, "model">,
  { triesPerModel = 2, thinking = "low", label = "gemini" }: {
    triesPerModel?: number;
    thinking?: "low" | "minimal";
    label?: string;
  } = {}
): Promise<{ response: GenerateContentResponse; model: string }> {
  const ai = getGemini();
  let lastErr: unknown = new Error("All Gemini models are cooling down (quota / overload). Try again shortly.");
  const now = Date.now();
  // Skip models that recently ran out of quota; if every model is cooling down, try them all anyway.
  const ready = GEMINI_MODELS.filter((m) => (cooldownUntil.get(m) ?? 0) <= now);
  const order = ready.length ? ready : GEMINI_MODELS;

  for (const model of order) {
    for (let i = 0; i < triesPerModel; i++) {
      const t0 = Date.now();
      try {
        const response = await ai.models.generateContent({
          ...params,
          model,
          config: {
            ...params.config,
            thinkingConfig: thinkingFor(model, thinking),
            // A hung call (overloaded model) moves on to the next model instead of blocking the demo.
            abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
          },
        });
        console.log(`[${label}] ${model} ok in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return { response, model };
      } catch (err) {
        lastErr = err;
        const msg = String((err as Error)?.message ?? err);
        console.warn(`[${label}] ${model} failed in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${msg.slice(0, 120)}`);
        const timedOut = /abort|timeout/i.test(msg) || (err as Error)?.name === "TimeoutError";
        if (/quota|RESOURCE_EXHAUSTED|429/i.test(msg)) {
          // Quota is per model and won't recover in seconds: skip this model for a while.
          cooldownUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
          break;
        }
        if (timedOut) {
          cooldownUntil.set(model, Date.now() + OVERLOAD_COOLDOWN_MS);
          break;
        }
        if (!isRetryable(err)) throw err; // bad key / bad request: don't hide it
        if (i < triesPerModel - 1) await sleep(1000 * 2 ** i);
        else cooldownUntil.set(model, Date.now() + OVERLOAD_COOLDOWN_MS);
      }
    }
  }
  throw lastErr;
}
