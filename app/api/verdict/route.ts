import { NextResponse } from "next/server";
import { z } from "zod";
import { generate } from "@/lib/gemini";
import { VERDICT_PROMPT } from "@/lib/prompts";
import { ExtractionSchema, VerdictModelSchema, VerifySchema, verdictJsonSchema, type Verdict } from "@/lib/schemas";

export const maxDuration = 60;

const InputSchema = z.object({
  extraction: ExtractionSchema,
  rules: z.object({
    base_score: z.number(),
    flags: z.array(z.object({ id: z.string(), weight: z.number(), title_ur: z.string(), detail: z.string() })),
  }),
  verify: VerifySchema.optional(),
  community: z.unknown().optional(),
});

function band(score: number): Verdict["verdict"] {
  if (score >= 60) return "HIGH_RISK";
  if (score >= 30) return "CAUTION";
  return "LOW_RISK";
}

export async function POST(req: Request) {
  const input = InputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Invalid input", details: input.error.issues }, { status: 400 });
  }
  const { extraction, rules, verify, community } = input.data;

  const payload = {
    documents: extraction.documents,
    rule_flags: rules.flags,
    base_score: rules.base_score,
    web_verification: verify ?? { available: false },
    community: community ?? null,
  };

  try {
    const { response } = await generate({
      contents: [{ role: "user", parts: [{ text: VERDICT_PROMPT }, { text: JSON.stringify(payload) }] }],
      config: { responseMimeType: "application/json", responseJsonSchema: verdictJsonSchema, temperature: 0.2 },
    }, { label: "verdict" });
    const model = VerdictModelSchema.parse(JSON.parse(response.text ?? "{}"));
    const adj = Math.max(-15, Math.min(15, model.score_adjustment));
    const risk_score = Math.max(0, Math.min(100, Math.round(rules.base_score + adj)));
    const verdict: Verdict = { ...model, score_adjustment: adj, base_score: rules.base_score, risk_score, verdict: band(risk_score) };
    return NextResponse.json(verdict);
  } catch (err) {
    // Fallback: rule flags alone still give a usable report.
    console.error("[verdict]", err);
    const risk_score = rules.base_score;
    const fallback: Verdict = {
      score_adjustment: 0,
      adjustment_reason: "AI verdict unavailable; rule-based score shown.",
      red_flags: rules.flags.slice(0, 6).map((f) => ({
        title_ur: f.title_ur,
        explanation_ur: f.title_ur,
        evidence: f.detail,
        severity: f.weight >= 20 ? "high" : f.weight >= 15 ? "medium" : "low",
      })),
      summary_ur: "AI ka tafseeli jawab abhi nahi mil saka, lekin neeche diye gaye khatre ke nishaan documents se pakde gaye hain.",
      next_steps_ur: [
        "Abhi koi paisa na dein.",
        "Agent ka OEP license Bureau of Emigration se check karein.",
        "Visa ko us mulk ke official government portal par verify karein.",
      ],
      base_score: rules.base_score,
      risk_score,
      verdict: band(risk_score),
    };
    return NextResponse.json(fallback);
  }
}
