import { NextResponse } from "next/server";
import { generate } from "@/lib/gemini";

// Checkpoint route: open /api/health to confirm the Gemini key works.
export async function GET() {
  try {
    const { response, model } = await generate({
      contents: "Reply with exactly: Visa Sach ready",
    });
    return NextResponse.json({ ok: true, model, reply: response.text });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error)?.message ?? err) },
      { status: 500 }
    );
  }
}
