import { NextResponse } from "next/server";
import { z } from "zod";
import { displayEntity, getSupabase, normalizeEntity, type EntityKind } from "@/lib/supabase";

const InputSchema = z.object({
  entities: z.array(z.object({ kind: z.enum(["company", "agent", "phone", "email_domain"]), value: z.string() })),
});

// Has anyone checked these companies / agents / numbers before?
// Free email domains (gmail.com) are skipped: they are too common to be meaningful.
export async function POST(req: Request) {
  const sb = getSupabase();
  if (!sb) return NextResponse.json({ available: false, hits: [] });

  const input = InputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const wanted = input.data.entities
    .filter((e) => e.kind !== "email_domain")
    .map((e) => ({ kind: e.kind as EntityKind, norm: normalizeEntity(e.kind, e.value), value: e.value }))
    .filter((e) => e.norm.length > 2);

  if (wanted.length === 0) return NextResponse.json({ available: true, hits: [] });

  const { data, error } = await sb
    .from("entities")
    .select("kind, value_normalized, display_value, check_count, high_risk_count")
    .in("value_normalized", wanted.map((w) => w.norm));

  if (error) {
    console.error("[lookup]", error);
    return NextResponse.json({ available: false, hits: [] });
  }

  const hits = (data ?? [])
    .filter((row) => wanted.some((w) => w.kind === row.kind && w.norm === row.value_normalized))
    .map((row) => ({
      kind: row.kind,
      label: displayEntity(row.kind as EntityKind, row.display_value),
      check_count: row.check_count,
      high_risk_count: row.high_risk_count,
    }));

  return NextResponse.json({ available: true, hits });
}
