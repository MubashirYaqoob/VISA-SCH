import { NextResponse } from "next/server";
import { z } from "zod";
import { generate } from "@/lib/gemini";
import { verifyPrompt } from "@/lib/prompts";
import { VerifySchema, type Verify } from "@/lib/schemas";

export const maxDuration = 60;

const InputSchema = z.object({
  entities: z.array(z.object({ kind: z.string(), value: z.string() })),
  country: z.string().nullable().optional(),
});

const CheckList = VerifySchema.shape.checks;

// Only business names go to Google Search — never anything about the applicant.
export async function POST(req: Request) {
  const input = InputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const items = input.data.entities
    .filter((e) => e.kind === "company" || e.kind === "agent")
    .slice(0, 4)
    .map((e) => ({ kind: e.kind, name: e.value }));

  const empty: Verify = { checks: [], sources: [], available: false };
  if (items.length === 0) return NextResponse.json(empty);

  try {
    const { response } = await generate({
      contents: verifyPrompt(items, input.data.country ?? null),
      config: { tools: [{ googleSearch: {} }], temperature: 0.1 },
    }, { label: "verify" });

    const text = response.text ?? "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    const checks = CheckList.safeParse(JSON.parse(json || "{}").checks);

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = chunks
      .map((c) => ({ title: c.web?.title ?? "", url: c.web?.uri ?? "" }))
      .filter((s) => s.url)
      .slice(0, 6);

    const result: Verify = {
      checks: checks.success ? checks.data : [],
      sources,
      available: checks.success,
    };
    return NextResponse.json(result);
  } catch (err) {
    // Graceful fallback: the report still works without web verification.
    console.error("[verify]", err);
    return NextResponse.json(empty);
  }
}
