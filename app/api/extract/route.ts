import { NextResponse } from "next/server";
import { generate } from "@/lib/gemini";
import { EXTRACT_PROMPT } from "@/lib/prompts";
import { ExtractionSchema, extractionJsonSchema } from "@/lib/schemas";

export const maxDuration = 60;

const MAX_FILES = 5;
const MAX_BYTES = 4 * 1024 * 1024; // per file, after client-side compression
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

// POST multipart/form-data with one or more "files".
// Images stay in memory only — nothing is written to disk or the database.
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ error: "Kam az kam ek document upload karein." }, { status: 400 });
    }
    if (files.length > MAX_FILES) {
      return NextResponse.json({ error: `Zyada se zyada ${MAX_FILES} documents.` }, { status: 400 });
    }

    const parts = [];
    for (const [i, file] of files.entries()) {
      if (!ALLOWED.includes(file.type)) {
        return NextResponse.json({ error: `File ${i + 1}: sirf JPG, PNG, WEBP ya PDF.` }, { status: 400 });
      }
      if (file.size > MAX_BYTES) {
        return NextResponse.json({ error: `File ${i + 1} bohat bari hai (max 4MB).` }, { status: 400 });
      }
      const data = Buffer.from(await file.arrayBuffer()).toString("base64");
      parts.push({ text: `Image ${i}:` });
      parts.push({ inlineData: { mimeType: file.type, data } });
    }

    const { response, model } = await generate({
      contents: [{ role: "user", parts: [{ text: EXTRACT_PROMPT }, ...parts] }],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: extractionJsonSchema,
        temperature: 0.1,
      },
    }, { label: "extract" });

    const parsed = ExtractionSchema.safeParse(JSON.parse(response.text ?? "{}"));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Gemini ka jawab samajh nahi aaya, dobara koshish karein.", details: parsed.error.issues },
        { status: 502 }
      );
    }

    return NextResponse.json({ ...parsed.data, model });
  } catch (err) {
    console.error("[extract]", err);
    return NextResponse.json(
      { error: "Documents parhne mein masla hua.", details: String((err as Error)?.message ?? err) },
      { status: 500 }
    );
  }
}
