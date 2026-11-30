import { z } from "zod";

// ---------- Step 1: extraction (one entry per uploaded image) ----------
export const MoneySchema = z.object({
  amount: z.number(),
  currency: z.string(),
});

export const ExtractedDocSchema = z.object({
  image_index: z.number().describe("0-based index of the uploaded image this came from"),
  doc_type: z.enum(["visa", "offer_letter", "contract", "receipt", "chat", "job_ad", "other"]),
  company_name: z.string().nullable(),
  job_title: z.string().nullable(),
  salary: MoneySchema.extend({ period: z.string().nullable() }).nullable(),
  country: z.string().nullable(),
  city: z.string().nullable(),
  emails: z.array(z.string()),
  phones: z.array(z.string()).describe("Business / agent phone numbers only, never the applicant's"),
  websites: z.array(z.string()),
  agent_name: z.string().nullable(),
  license_no: z.string().nullable().describe("Overseas Employment Promoter (OEP) licence number if printed"),
  visa_or_ref_no_present: z.boolean().describe("true if a visa/reference number is printed; do NOT copy the number"),
  amount_paid_or_demanded: MoneySchema.extend({ method: z.string().nullable() }).nullable(),
  visual_flags: z.array(z.string()).describe("Signs of forgery: spelling mistakes, blurry/pasted logo, mismatched fonts, missing stamp, odd formatting"),
  chat_flags: z.array(z.string()).describe("For chats/ads only: urgency, advance payment, personal account, guaranteed visa, etc."),
  unfair_terms: z.array(z.string()).describe("Exploitative clauses: employer keeps passport, worker pays visa/ticket costs, excessive hours, no overtime, etc."),
  summary: z.string().describe("One-line English summary of what this document is"),
});

export const ExtractionSchema = z.object({
  documents: z.array(ExtractedDocSchema),
});

export type ExtractedDoc = z.infer<typeof ExtractedDocSchema>;
export type Extraction = z.infer<typeof ExtractionSchema>;

export const extractionJsonSchema = z.toJSONSchema(ExtractionSchema);

// ---------- Step 3: web verification (Google Search grounding) ----------
export const VerifySchema = z.object({
  checks: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["company", "agent"]),
      found_online: z.boolean(),
      fraud_reports_found: z.boolean(),
      note: z.string(),
    })
  ),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
  available: z.boolean(),
});
export type Verify = z.infer<typeof VerifySchema>;

// ---------- Step 4: final verdict ----------
export const VerdictModelSchema = z.object({
  score_adjustment: z.number().min(-15).max(15).describe("Adjust the rule-based score by at most ±15"),
  adjustment_reason: z.string(),
  red_flags: z.array(
    z.object({
      title_ur: z.string(),
      explanation_ur: z.string(),
      evidence: z.string(),
      severity: z.enum(["low", "medium", "high"]),
    })
  ),
  summary_ur: z.string(),
  next_steps_ur: z.array(z.string()),
});
export const verdictJsonSchema = z.toJSONSchema(VerdictModelSchema);

export type Verdict = z.infer<typeof VerdictModelSchema> & {
  risk_score: number;
  verdict: "LOW_RISK" | "CAUTION" | "HIGH_RISK";
  base_score: number;
};
