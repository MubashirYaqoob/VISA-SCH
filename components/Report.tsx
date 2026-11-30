"use client";

import { useState } from "react";
import type { Extraction, Verdict, Verify } from "@/lib/schemas";
import type { RuleFlag } from "@/lib/rules";

export type CommunityHit = {
  kind: string;
  label: string; // masked for phones
  check_count: number;
  high_risk_count: number;
};

const BAND = {
  HIGH_RISK: { text: "Khatra zyada hai", icon: "⛔", ring: "#c2312b", bg: "bg-danger-soft", fg: "text-danger" },
  CAUTION: { text: "Ehtiyaat karein", icon: "⚠️", ring: "#b7791f", bg: "bg-warn-soft", fg: "text-warn" },
  LOW_RISK: { text: "Khatra kam hai", icon: "✅", ring: "#1f8a4c", bg: "bg-ok-soft", fg: "text-ok" },
} as const;

const SEV_DOT = { high: "bg-danger", medium: "bg-warn", low: "bg-neutral-400" } as const;

// Short labels for the score-breakdown chart.
const FLAG_LABEL: Record<string, string> = {
  COMPANY_MISMATCH: "Company ka farq",
  SALARY_MISMATCH: "Tankhwah ka farq",
  JOB_MISMATCH: "Job ka farq",
  FREE_EMAIL: "Gmail / Yahoo email",
  PERSONAL_PAYMENT: "Personal JazzCash",
  NO_OEP_LICENCE: "License number nahi",
  FORGERY_SIGNS: "Jaali hone ke nishaan",
  AGENT_PRESSURE: "Agent ka pressure",
  UNFAIR_TERMS: "Nainsafi shartein",
};

const firstSentence = (s: string) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim();

function Gauge({ score, color }: { score: number; color: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="h-32 w-32 shrink-0" role="img" aria-label={`Risk score ${score} out of 100`}>
      <circle cx="64" cy="64" r={r} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="11" />
      <circle
        cx="64"
        cy="64"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="11"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        transform="rotate(-90 64 64)"
        style={{ transition: "stroke-dashoffset 1.2s ease" }}
      />
      <text x="64" y="66" textAnchor="middle" fontSize="34" fontWeight="800" fill="#16201b">
        {score}
      </text>
      <text x="64" y="86" textAnchor="middle" fontSize="11" fill="#6b7280">
        / 100
      </text>
    </svg>
  );
}

function SpeakButton({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  // The report only renders after a client-side check, never during SSR, so window is safe here.
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;

  const speak = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    // Roman Urdu reads most naturally with a South-Asian English voice.
    const voice =
      voices.find((v) => v.lang === "ur-PK") ||
      voices.find((v) => v.lang === "en-IN") ||
      voices.find((v) => v.lang.startsWith("en"));
    if (voice) u.voice = voice;
    u.rate = 0.92;
    u.onend = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
  };

  return (
    <button
      type="button"
      onClick={speak}
      className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-white transition hover:opacity-85"
    >
      {speaking ? "⏹ Rokein" : "🔊 Sun lein"}
    </button>
  );
}

function Card({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-500">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

// Single-series horizontal bars: how many risk points each signal contributed.
function ScoreBreakdown({ flags }: { flags: RuleFlag[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const rows = [...flags].sort((a, b) => b.weight - a.weight).slice(0, 6);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.weight));
  return (
    <Card title="Khatra kahan se aaya" aside={<span className="text-xs text-neutral-400">risk points</span>}>
      <ul className="space-y-2.5">
        {rows.map((f) => (
          <li
            key={f.id}
            className="group relative grid grid-cols-[9.5rem_1fr_2rem] items-center gap-3 text-sm"
            onMouseEnter={() => setHover(f.id)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="truncate text-neutral-700">{FLAG_LABEL[f.id] ?? f.title_ur}</span>
            <span className="h-3 rounded-full bg-neutral-100">
              <span
                className="block h-3 rounded-full bg-danger transition-[width] duration-700"
                style={{ width: `${(f.weight / max) * 100}%`, opacity: hover && hover !== f.id ? 0.35 : 1 }}
              />
            </span>
            <span className="text-right font-semibold tabular-nums text-neutral-800">+{f.weight}</span>
            {hover === f.id && (
              <span className="absolute left-40 top-6 z-10 max-w-xs rounded-lg bg-foreground px-3 py-2 text-xs text-white shadow-lg">
                {f.detail}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// Share of past checks on the same agent/number that came back high-risk.
function CommunityBar({ hit }: { hit: CommunityHit }) {
  const pct = Math.round((hit.high_risk_count / hit.check_count) * 100);
  return (
    <Card title="Community">
      <p className="text-sm text-neutral-700">
        <b className="text-foreground">{hit.label}</b> ko pehle <b>{hit.check_count} log</b> check kar chuke hain
      </p>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${pct}% high risk`}>
        <span className="h-full rounded-l-full bg-danger" style={{ width: `${pct}%` }} />
        <span className="h-full flex-1 rounded-r-full bg-neutral-200" />
      </div>
      <div className="mt-2 flex justify-between text-xs text-neutral-600">
        <span>⛔ {hit.high_risk_count} dafa High Risk</span>
        <span>{hit.check_count - hit.high_risk_count} dafa kam khatra</span>
      </div>
    </Card>
  );
}

function FlagItem({ f }: { f: Verdict["red_flags"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-neutral-50"
      >
        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${SEV_DOT[f.severity]}`} />
        <span className="flex-1">
          <span className="block font-semibold">{f.title_ur}</span>
          <span className="line-clamp-1 text-sm text-neutral-600">{firstSentence(f.explanation_ur)}</span>
          {open && (
            <span className="mt-2 block rounded-lg bg-neutral-100 px-3 py-2 font-mono text-xs text-neutral-700">
              🔎 {f.evidence}
            </span>
          )}
        </span>
        <span className="text-xs text-neutral-400">{open ? "▲" : "Saboot ▼"}</span>
      </button>
    </li>
  );
}

function MismatchTable({ extraction }: { extraction: Extraction }) {
  const docs = extraction.documents.filter((d) => d.doc_type !== "chat");
  if (docs.length < 2) return null;
  const rows: { label: string; get: (d: Extraction["documents"][number]) => string }[] = [
    { label: "Company", get: (d) => d.company_name ?? "—" },
    { label: "Job", get: (d) => d.job_title ?? "—" },
    { label: "Tankhwah", get: (d) => (d.salary ? `${d.salary.amount} ${d.salary.currency}` : "—") },
  ];
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-neutral-500">
            <th className="py-2 pr-3"></th>
            {docs.map((d, i) => (
              <th key={i} className="py-2 pr-3 capitalize">
                {d.doc_type.replace("_", " ")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const vals = docs.map(r.get);
            const mismatch = new Set(vals.filter((v) => v !== "—").map(norm)).size > 1;
            return (
              <tr key={r.label} className="border-t border-neutral-100">
                <td className="py-2 pr-3 font-medium">
                  {mismatch ? "❌" : "✓"} {r.label}
                </td>
                {vals.map((v, i) => (
                  <td key={i} className={`py-2 pr-3 ${mismatch ? "font-semibold text-danger" : ""}`}>
                    {v}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Report({
  verdict,
  extraction,
  verify,
  community,
  flags,
  onReset,
}: {
  verdict: Verdict;
  extraction: Extraction;
  verify: Verify | null;
  community: CommunityHit[];
  flags: RuleFlag[];
  onReset: () => void;
}) {
  const [showAllFlags, setShowAllFlags] = useState(false);
  const b = BAND[verdict.verdict];
  const summary = firstSentence(verdict.summary_ur);
  const steps = verdict.next_steps_ur.slice(0, 3);
  const spoken = `${b.text}. ${summary} ${steps.join(". ")}`;
  const topHit = [...community]
    .filter((c) => c.check_count > 1)
    .sort((a, b2) => b2.high_risk_count - a.high_risk_count || b2.check_count - a.check_count)[0];
  const shownFlags = showAllFlags ? verdict.red_flags : verdict.red_flags.slice(0, 3);

  return (
    <div className="space-y-4">
      {/* Hero */}
      <section className={`rounded-3xl p-6 ${b.bg}`}>
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <Gauge score={verdict.risk_score} color={b.ring} />
          <div className="flex-1 text-center sm:text-left">
            <p className={`text-3xl font-extrabold tracking-tight ${b.fg}`}>
              {b.icon} {b.text}
            </p>
            <p className="mt-2 text-[15px] leading-relaxed text-neutral-800">{summary}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <SpeakButton text={spoken} />
              <span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-medium text-neutral-700">
                📄 {extraction.documents.length} documents
              </span>
              <span className="rounded-full bg-white/70 px-3 py-1.5 text-xs font-medium text-neutral-700">
                🚩 {verdict.red_flags.length} khatre
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Charts */}
      <div className={`grid gap-4 ${topHit ? "md:grid-cols-[1.6fr_1fr]" : ""}`}>
        <ScoreBreakdown flags={flags} />
        {topHit && <CommunityBar hit={topHit} />}
      </div>

      {/* Top red flags */}
      <Card
        title="Sab se bare khatre"
        aside={
          verdict.red_flags.length > 3 && (
            <button onClick={() => setShowAllFlags((s) => !s)} className="text-xs font-semibold text-brand">
              {showAllFlags ? "Kam dikhayein" : `Sab ${verdict.red_flags.length} dekhein`}
            </button>
          )
        }
      >
        <ul className="-mx-2 divide-y divide-neutral-100">
          {shownFlags.map((f, i) => (
            <FlagItem key={i} f={f} />
          ))}
        </ul>
      </Card>

      {/* Next steps */}
      <Card title="Ab kya karein">
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={i} className="rounded-xl bg-brand-soft p-3 text-sm">
              <span className="mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
      </Card>

      {/* Details, collapsed */}
      <details className="group rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
        <summary className="cursor-pointer list-none text-sm font-bold uppercase tracking-wide text-neutral-500">
          <span className="group-open:hidden">▸</span>
          <span className="hidden group-open:inline">▾</span> Mazeed tafseel
        </summary>
        <div className="mt-4 space-y-5">
          <div>
            <p className="mb-2 text-sm font-semibold">📑 Documents ka muqabla</p>
            <MismatchTable extraction={extraction} />
          </div>
          {verify?.available && verify.checks.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold">🌐 Online tasdeeq (Google Search)</p>
              <ul className="space-y-1.5 text-sm">
                {verify.checks.map((c, i) => (
                  <li key={i}>
                    {c.fraud_reports_found ? "🚨" : c.found_online ? "✅" : "❓"} <b>{c.name}</b> —{" "}
                    <span className="text-neutral-600">
                      {c.found_online ? "online record mila" : "koi pakka record nahi mila"}
                    </span>
                  </li>
                ))}
              </ul>
              {verify.sources.length > 0 && (
                <p className="mt-2 text-xs text-neutral-500">
                  Sources:{" "}
                  {verify.sources.map((s, i) => (
                    <a key={i} href={s.url} target="_blank" rel="noreferrer" className="mr-2 underline">
                      {s.title || `link ${i + 1}`}
                    </a>
                  ))}
                </p>
              )}
            </div>
          )}
        </div>
      </details>

      <div className="flex flex-col items-center gap-3 pt-2">
        <button
          onClick={onReset}
          className="rounded-full border border-neutral-300 bg-white px-5 py-2 text-sm font-semibold hover:border-brand"
        >
          ↺ Naya check
        </button>
        <p className="max-w-md text-center text-xs text-neutral-400">
          Ye sirf khatre ke nishaan hain, qanooni faisla nahi. Aakhri tasdeeq official portal se karein. Aap ke documents
          save nahi kiye gaye.
        </p>
      </div>
    </div>
  );
}
