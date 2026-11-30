import type { ExtractedDoc } from "./schemas";

// Deterministic checks — no AI. Same input always gives the same flags and score,
// so the risk number stays stable while Gemini explains it.

export type RuleFlag = {
  id: string;
  weight: number;
  title_ur: string;
  detail: string;
};

export type RulesResult = {
  base_score: number;
  flags: RuleFlag[];
  entities: { kind: "company" | "agent" | "phone" | "email_domain"; value: string }[];
};

const FREE_EMAIL = /@(gmail|yahoo|hotmail|outlook|live|ymail|aol|proton(mail)?)\./i;
const PERSONAL_WALLET = /jazz\s*cash|easy\s*paisa|personal|sadapay|nayapay/i;

// "Al-Noor Trading L.L.C" -> "alnoor"; "Al-Nour Construction Co." -> "alnour"
function companyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(l\.?l\.?c|llc|co|company|ltd|limited|pvt|trading|construction|group|est|establishment|fze|fzc)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// "MALIK OVERSEAS", "Malik Overseas Agent", "Malik Overseas Employment Promoter" -> "malikoverseas"
function agentKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(employment promoters?|agent|agency|oep|pvt|ltd)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Keep the first spelling seen for each normalised key.
function distinctBy(values: (string | null | undefined)[], key: (v: string) => string): string[] {
  const seen = new Map<string, string>();
  for (const v of values) if (v && !seen.has(key(v))) seen.set(key(v), v);
  return [...seen.values()];
}

function distinct<T>(arr: (T | null | undefined)[]): T[] {
  return [...new Set(arr.filter((x): x is T => x != null && x !== ""))];
}

// Normalise to AED-ish monthly amount only when currencies match; otherwise compare raw per currency.
function salaryKey(d: ExtractedDoc): string | null {
  if (!d.salary) return null;
  return `${d.salary.amount} ${d.salary.currency.toUpperCase()}`;
}

export function runRules(docs: ExtractedDoc[]): RulesResult {
  const flags: RuleFlag[] = [];
  const add = (f: RuleFlag) => flags.push(f);

  // 1. Company name mismatch across documents
  const companies = distinct(docs.map((d) => d.company_name));
  const companyKeys = distinct(companies.map(companyKey));
  if (companyKeys.length > 1) {
    add({
      id: "COMPANY_MISMATCH",
      weight: 25,
      title_ur: "Documents mein company ka naam alag hai",
      detail: companies.join(" vs "),
    });
  }

  // 2. Salary mismatch
  const salaries = distinct(docs.map(salaryKey));
  if (salaries.length > 1) {
    add({ id: "SALARY_MISMATCH", weight: 20, title_ur: "Tankhwah mein farq", detail: salaries.join(" vs ") });
  }

  // 3. Job title mismatch (ignore chats/ads, they are informal)
  const formalDocs = docs.filter((d) => !["chat", "job_ad"].includes(d.doc_type));
  const jobs = distinct(formalDocs.map((d) => d.job_title?.trim().toLowerCase()));
  if (jobs.length > 1) {
    add({ id: "JOB_MISMATCH", weight: 15, title_ur: "Naukri ka ohda (job) alag alag likha hai", detail: jobs.join(" vs ") });
  }

  // 4. Free email on official documents
  const freeEmails = distinct(
    formalDocs.flatMap((d) => d.emails).filter((e) => FREE_EMAIL.test(e))
  );
  if (freeEmails.length) {
    add({ id: "FREE_EMAIL", weight: 15, title_ur: "Official kaghaz par Gmail/Yahoo email", detail: freeEmails.join(", ") });
  }

  // 5. Payment to a personal wallet / account
  const payments = docs.map((d) => d.amount_paid_or_demanded).filter((p) => p != null);
  const personal = payments.filter((p) => p!.method && PERSONAL_WALLET.test(p!.method));
  if (personal.length) {
    add({
      id: "PERSONAL_PAYMENT",
      weight: 20,
      title_ur: "Paise personal JazzCash/Easypaisa account par maange gaye",
      detail: personal.map((p) => `${p!.amount} ${p!.currency} via ${p!.method}`).join(", "),
    });
  }

  // 6. Agent involved but no OEP licence anywhere
  const agentPresent = docs.some((d) => d.agent_name);
  const licencePresent = docs.some((d) => d.license_no && d.license_no.replace(/[_\s-]/g, "").length > 2);
  if (agentPresent && !licencePresent) {
    add({ id: "NO_OEP_LICENCE", weight: 15, title_ur: "Agent ka OEP license number maujood nahi", detail: "No licence number on any document" });
  }

  // 7. Gemini-observed signals, counted (capped) so they move the score deterministically
  const visual = docs.flatMap((d) => d.visual_flags);
  if (visual.length) {
    add({ id: "FORGERY_SIGNS", weight: Math.min(visual.length * 5, 15), title_ur: "Jaali hone ke nishaan", detail: visual.join("; ") });
  }
  const chat = docs.flatMap((d) => d.chat_flags);
  if (chat.length) {
    add({ id: "AGENT_PRESSURE", weight: Math.min(chat.length * 5, 20), title_ur: "Agent ki baaton mein fraud ke pattern", detail: chat.join("; ") });
  }
  const unfair = docs.flatMap((d) => d.unfair_terms ?? []);
  if (unfair.length) {
    add({ id: "UNFAIR_TERMS", weight: Math.min(unfair.length * 5, 15), title_ur: "Contract mein nainsafi wali shartein", detail: unfair.join("; ") });
  }

  const base_score = Math.min(100, flags.reduce((s, f) => s + f.weight, 0));

  // Entities for the community database — business identifiers only, never the applicant.
  const entities: RulesResult["entities"] = [
    ...companies.map((v) => ({ kind: "company" as const, value: v })),
    ...distinctBy(docs.map((d) => d.agent_name), agentKey).map((v) => ({ kind: "agent" as const, value: v })),
    ...distinct(docs.flatMap((d) => d.phones)).map((v) => ({ kind: "phone" as const, value: v })),
    ...distinct(freeEmails.map((e) => e.split("@")[1]?.toLowerCase())).map((v) => ({ kind: "email_domain" as const, value: v })),
  ];

  return { base_score, flags, entities };
}
