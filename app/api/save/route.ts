import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase, normalizeEntity } from "@/lib/supabase";

const InputSchema = z.object({
  entities: z.array(z.object({ kind: z.enum(["company", "agent", "phone", "email_domain"]), value: z.string() })),
  verdict: z.object({ risk_score: z.number(), verdict: z.enum(["LOW_RISK", "CAUTION", "HIGH_RISK"]) }),
  flag_ids: z.array(z.string()),
  extraction: z
    .object({ documents: z.array(z.object({ country: z.string().nullable(), job_title: z.string().nullable() })) })
    .optional(),
});

// Saves ONLY anonymous signals. Documents, applicant names, passport/CNIC never reach this route.
export async function POST(req: Request) {
  const sb = getSupabase();
  if (!sb) return NextResponse.json({ saved: false, reason: "supabase not configured" });

  const input = InputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { entities, verdict, flag_ids, extraction } = input.data;

  const docs = extraction?.documents ?? [];
  const { data: check, error } = await sb
    .from("checks")
    .insert({
      risk_score: Math.round(verdict.risk_score),
      verdict: verdict.verdict,
      country: docs.find((d) => d.country)?.country ?? null,
      job_title: docs.find((d) => d.job_title)?.job_title ?? null,
      flag_ids,
    })
    .select("id")
    .single();

  if (error || !check) {
    console.error("[save]", error);
    return NextResponse.json({ saved: false }, { status: 500 });
  }

  const high = verdict.verdict === "HIGH_RISK";
  const seen = new Set<string>();
  for (const e of entities) {
    const norm = normalizeEntity(e.kind, e.value);
    if (norm.length < 3 || seen.has(`${e.kind}:${norm}`)) continue;
    seen.add(`${e.kind}:${norm}`);
    const { data: entityId, error: rpcErr } = await sb.rpc("bump_entity", {
      p_kind: e.kind,
      p_norm: norm,
      p_display: e.value,
      p_high: high,
    });
    if (rpcErr) {
      console.error("[save] bump_entity", rpcErr);
      continue;
    }
    await sb.from("check_entities").insert({ check_id: check.id, entity_id: entityId });
  }

  return NextResponse.json({ saved: true });
}
