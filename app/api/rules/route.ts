import { NextResponse } from "next/server";
import { ExtractionSchema } from "@/lib/schemas";
import { runRules } from "@/lib/rules";

// POST the JSON returned by /api/extract → deterministic flags + base score.
export async function POST(req: Request) {
  const parsed = ExtractionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid extraction data", details: parsed.error.issues }, { status: 400 });
  }
  return NextResponse.json(runRules(parsed.data.documents));
}
