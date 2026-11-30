"use client";

import { useState } from "react";
import type { Extraction, Verdict, Verify } from "@/lib/schemas";

export type CommunityHit = {
  kind: string;
  label: string; // masked for phones
  check_count: number;
  high_risk_count: number;
};

const BAND = {
  HIGH_RISK: { text: "Khatra zyada hai", emoji: "🔴", ring: "#c2312b", bg: "bg-danger-soft", fg: "text-danger" },
  CAUTION: { text: "Ehtiyaat karein", emoji: "🟡", ring: "#b7791f", bg: "bg-warn-soft", fg: "text-warn" },
  LOW_RISK: { text: "Khatra kam hai", emoji: "🟢", ring: "#1f8a4c", bg: "bg-ok-soft", fg: "text-ok" },
} as const;

const SEV = {
  high: "border-danger bg-danger-soft",
  medium: "border-warn bg-warn-soft",
  low: "border-neutral-300 bg-neutral-50",
} as const;

function Gauge({ score, color }: { score: number; color: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="h-36 w-36" role="img" aria-label={`Risk score ${score} out of 100`}>
      <circle cx="64" cy="64" r={r} fill="none" stroke="#e5e7eb" strokeWidth="12" />
      <circle
        cx="64"
        cy="64"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        transform="rotate(-90 64 64)"
        style={{ transition: "stroke-dashoffset 1s ease" }}
      />
      <text x="64" y="62" textAnchor="middle" fontSize="30" fontWeight="700" fill={color}>
        {score}
      </text>
      <text x="64" y="84" textAnchor="middle" fontSize="12" fill="#6b7280">
        / 100 khatra
      </text>
    </svg>
  );
}

function SpeakButton({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  // The report only renders after a client-side check, never during SSR, so window is safe here.
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  if (!supported) return null;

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
      className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
    >
      {speaking ? "⏹ Rokein" : "🔊 Suniye"}
    </button>
  );
}

function MismatchTable({ extraction }: { extraction: Extraction }) {
  const docs = extraction.documents.filter((d) => d.doc_type !== "chat");
  if (docs.length < 2) return null;
  const rows: { label: string; get: (d: Extraction["documents"][number]) => string }[] = [
    { label: "Company", get: (d) => d.company_name ?? "—" },
    { label: "Job", get: (d) => d.job_title ?? "—" },
    { label: "Tankhwah", get: (d) => (d.salary ? `${d.salary.amount} ${d.salary.currency}` : "—") },
    { label: "Shehar", get: (d) => d.city ?? "—" },
  ];
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="mb-3 text-lg font-bold">📑 Documents ka muqabla</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-neutral-500">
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
              const known = vals.filter((v) => v !== "—").map(norm);
              const mismatch = new Set(known).size > 1;
              return (
                <tr key={r.label} className={`border-t ${mismatch ? "bg-danger-soft" : ""}`}>
                  <td className="py-2 pr-3 font-medium">
                    {mismatch ? "❌ " : "✓ "}
                    {r.label}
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
    </section>
  );
}

export function Report({
  verdict,
  extraction,
  verify,
  community,
  onReset,
}: {
  verdict: Verdict;
  extraction: Extraction;
  verify: Verify | null;
  community: CommunityHit[];
  onReset: () => void;
}) {
  const b = BAND[verdict.verdict];
  const spoken = `${b.text}. ${verdict.summary_ur} ${verdict.next_steps_ur.join(". ")}`;
  const repeat = community
    .filter((c) => c.check_count > 0)
    .sort((a, b) => b.high_risk_count - a.high_risk_count || b.check_count - a.check_count)
    .slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Verdict header */}
      <section className={`flex flex-col items-center gap-5 rounded-2xl p-6 shadow-sm sm:flex-row ${b.bg}`}>
        <Gauge score={verdict.risk_score} color={b.ring} />
        <div className="flex-1 text-center sm:text-left">
          <p className={`text-2xl font-extrabold ${b.fg}`}>
            {b.emoji} {b.text}
          </p>
          <p className="mt-2 leading-relaxed">{verdict.summary_ur}</p>
          <div className="mt-3">
            <SpeakButton text={spoken} />
          </div>
        </div>
      </section>

      {/* Community */}
      {repeat.length > 0 && (
        <section className="rounded-2xl border border-danger/30 bg-white p-5 shadow-sm">
          <h3 className="text-lg font-bold">👥 Community ki maloomat</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {repeat.map((c, i) => (
              <li key={i}>
                <b>{c.label}</b> ko pehle <b>{c.check_count}</b> log check kar chuke hain —{" "}
                <span className="font-semibold text-danger">{c.high_risk_count} dafa High Risk</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Red flags */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold">🚩 Khatre ke nishaan</h3>
        {verdict.red_flags.map((f, i) => (
          <article key={i} className={`rounded-xl border-l-4 p-4 ${SEV[f.severity]}`}>
            <p className="font-semibold">{f.title_ur}</p>
            <p className="mt-1 text-sm leading-relaxed">{f.explanation_ur}</p>
            <p className="mt-2 rounded bg-white/70 px-2 py-1 font-mono text-xs text-neutral-700">🔎 {f.evidence}</p>
          </article>
        ))}
      </section>

      <MismatchTable extraction={extraction} />

      {/* Web verification */}
      {verify?.available && verify.checks.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-bold">🌐 Online tasdeeq (Google Search)</h3>
          <ul className="space-y-2 text-sm">
            {verify.checks.map((c, i) => (
              <li key={i} className="flex gap-2">
                <span>{c.fraud_reports_found ? "🚨" : c.found_online ? "✅" : "❓"}</span>
                <span>
                  <b>{c.name}</b> — {c.found_online ? "online record mila" : "koi pakka record nahi mila"}
                  {c.fraud_reports_found && ", fraud ki khabrein mili"}
                  <span className="block text-neutral-500">{c.note}</span>
                </span>
              </li>
            ))}
          </ul>
          {verify.sources.length > 0 && (
            <p className="mt-3 text-xs text-neutral-500">
              Sources:{" "}
              {verify.sources.map((s, i) => (
                <a key={i} href={s.url} target="_blank" rel="noreferrer" className="mr-2 underline">
                  {s.title || `link ${i + 1}`}
                </a>
              ))}
            </p>
          )}
        </section>
      )}

      {/* Next steps */}
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-lg font-bold">👉 Ab kya karein</h3>
        <ol className="list-decimal space-y-1 pl-5">
          {verdict.next_steps_ur.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </section>

      <p className="text-center text-xs text-neutral-500">
        Visa Sach sirf khatre ke nishaan batata hai — ye qanooni faisla nahi. Aakhri tasdeeq hamesha official
        government portal se karein. Aap ke documents save nahi kiye gaye.
      </p>

      <div className="text-center">
        <button onClick={onReset} className="rounded-full border border-neutral-300 bg-white px-5 py-2 font-semibold">
          ↺ Naya check
        </button>
      </div>
    </div>
  );
}
