import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

// Returns null when Supabase is not configured, so the app keeps working without it.
export function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!client) client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

export type EntityKind = "company" | "agent" | "phone" | "email_domain";

const COMPANY_NOISE = /\b(l\.?l\.?c|llc|co|company|ltd|limited|pvt|fze|fzc|est|establishment)\b\.?/g;
const AGENT_NOISE = /\b(employment promoters?|agent|agency|oep|pvt|ltd)\b/g;

export function normalizeEntity(kind: EntityKind, value: string): string {
  const v = value.toLowerCase().trim();
  switch (kind) {
    case "phone": {
      // Compare on the last 10 digits so +92 300... and 0300... match.
      const digits = v.replace(/\D/g, "");
      return digits.slice(-10);
    }
    case "company":
      return v.replace(COMPANY_NOISE, "").replace(/[^a-z0-9]/g, "");
    case "agent":
      return v.replace(AGENT_NOISE, "").replace(/[^a-z0-9]/g, "");
    case "email_domain":
      return v.replace(/^.*@/, "");
  }
}

// Phone numbers are shown masked: 0300-***-4567
export function displayEntity(kind: EntityKind, value: string): string {
  if (kind !== "phone") return value;
  const d = value.replace(/\D/g, "");
  if (d.length < 7) return "***";
  return `${value.trim().slice(0, 5)}***${d.slice(-4)}`;
}
