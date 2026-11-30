"use client";

import { useEffect, useMemo, useState } from "react";
import { UploadZone } from "@/components/UploadZone";
import { ProgressSteps, STEPS, type StepId, type StepState } from "@/components/ProgressSteps";
import { Report, type CommunityHit } from "@/components/Report";
import { compressImage, loadSamples, postJSON } from "@/lib/client";
import type { Extraction, Verdict, Verify } from "@/lib/schemas";
import type { RuleFlag, RulesResult } from "@/lib/rules";

type Phase = "upload" | "working" | "report";

const initialSteps = () => Object.fromEntries(STEPS.map((s) => [s.id, "todo"])) as Record<StepId, StepState>;

export default function Home() {
  const [files, setFiles] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("upload");
  const [steps, setSteps] = useState(initialSteps);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    extraction: Extraction;
    verdict: Verdict;
    verify: Verify | null;
    community: CommunityHit[];
    flags: RuleFlag[];
  } | null>(null);

  const mark = (id: StepId, s: StepState) => setSteps((prev) => ({ ...prev, [id]: s }));

  async function run(input: File[], { demo = false }: { demo?: boolean } = {}) {
    setError(null);
    setPhase("working");
    setSteps(initialSteps());
    try {
      // 1. Extract
      mark("extract", "active");
      const form = new FormData();
      for (const f of await Promise.all(input.map((f) => compressImage(f)))) form.append("files", f);
      const res = await fetch("/api/extract", { method: "POST", body: form });
      const extraction = await res.json();
      if (!res.ok) {
        const detail = typeof extraction.details === "string" ? ` — ${extraction.details.slice(0, 160)}` : "";
        throw new Error((extraction.error || "Documents parhne mein masla hua") + detail);
      }
      mark("extract", "done");

      // 2. Rules
      mark("rules", "active");
      const rules = await postJSON<RulesResult>("/api/rules", extraction);
      mark("rules", "done");

      const country = (extraction as Extraction).documents.find((d) => d.country)?.country ?? null;

      // 3 + 4. Community lookup and web verification in parallel (both optional)
      mark("community", "active");
      mark("verify", "active");
      const [community, verify] = await Promise.all([
        postJSON<{ hits: CommunityHit[]; available: boolean }>("/api/lookup", { entities: rules.entities })
          .then((r) => {
            mark("community", r.available ? "done" : "skipped");
            return r.hits;
          })
          .catch(() => {
            mark("community", "skipped");
            return [] as CommunityHit[];
          }),
        postJSON<Verify>("/api/verify", { entities: rules.entities, country })
          .then((v) => {
            mark("verify", v.available ? "done" : "skipped");
            return v;
          })
          .catch(() => {
            mark("verify", "skipped");
            return null;
          }),
      ]);

      // 5. Verdict
      mark("verdict", "active");
      const verdict = await postJSON<Verdict>("/api/verdict", {
        extraction,
        rules,
        verify: verify ?? undefined,
        community,
      });
      mark("verdict", "done");

      // Save anonymous signals for the community (fire-and-forget)
      postJSON("/api/save", { entities: rules.entities, verdict, flag_ids: rules.flags.map((f) => f.id), extraction }).catch(
        () => {}
      );

      setResult({ extraction, verdict, verify, community, flags: rules.flags });
      setPhase("report");
    } catch (e) {
      // Demo safety net: if Gemini is rate-limited or offline, show the saved demo report.
      if (demo) {
        const cached = await fetch("/demo-result.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (cached) {
          setResult(cached);
          setPhase("report");
          return;
        }
      }
      setError((e as Error).message);
      setPhase("upload");
    }
  }

  async function runDemo() {
    const samples = await loadSamples();
    setFiles(samples);
    setConsent(true);
    run(samples, { demo: true });
  }

  function reset() {
    setFiles([]);
    setResult(null);
    setPhase("upload");
    setSteps(initialSteps());
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* Nav */}
      <nav className="sticky top-0 z-20 border-b border-black/5 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <button onClick={reset} className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-lg text-white">✓</span>
            <span className="text-lg font-extrabold tracking-tight">Visa Sach</span>
            <span className="font-urdu hidden text-lg leading-[1.6] text-brand sm:inline" dir="rtl">
              ویزا سچ
            </span>
          </button>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
            Powered by Gemini
          </span>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10">
        {phase === "upload" && (
          <>
            {/* Hero */}
            <section className="grid items-start gap-10 lg:grid-cols-[1.05fr_1fr]">
              <div className="pt-4 lg:pt-10">
                <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand">Baahar naukri ka offer mila?</p>
                <h1 className="mt-4 text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
                  Paise dene se pehle,
                  <br />
                  <span className="bg-gradient-to-r from-brand to-[#1f9d72] bg-clip-text text-transparent">sach jaanein.</span>
                </h1>
                <p className="mt-6 max-w-lg text-lg leading-relaxed text-neutral-600">
                  Visa, offer letter, contract aur agent ki chat ki photo lein. Gemini sab documents milata hai, company
                  online check karta hai, aur asaan Urdu mein batata hai ke khatra kitna hai.
                </p>
                <ul className="mt-8 grid max-w-lg grid-cols-3 gap-2 sm:gap-3">
                  {[
                    ["~30 sec", "mein faisla"],
                    ["0", "documents save"],
                    ["🔊", "Urdu mein sunein"],
                  ].map(([a, b]) => (
                    <li key={b} className="rounded-2xl border border-black/5 bg-white px-3 py-3 shadow-sm sm:px-4">
                      <p className="text-xl font-extrabold text-foreground">{a}</p>
                      <p className="text-xs text-neutral-500 sm:text-sm">{b}</p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Upload card */}
              <div className="rounded-3xl border border-black/5 bg-white p-6 shadow-[0_20px_60px_-20px_rgba(15,107,79,0.25)]">
                <UploadZone files={files} onChange={setFiles} />

                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-background p-4 text-sm">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0f6b4f]"
                  />
                  <span className="text-neutral-700">
                    Documents jaanch ke liye Google Gemini ko jayenge aur <b>save nahi honge</b>. Maine{" "}
                    <b>passport / CNIC number chhupa diya</b> hai.
                  </span>
                </label>

                {error && <p className="mt-4 rounded-2xl bg-danger-soft p-3 text-sm text-danger">⚠️ {error}</p>}

                <button
                  disabled={!files.length || !consent}
                  onClick={() => run(files)}
                  className="mt-4 w-full rounded-2xl bg-brand px-6 py-4 text-lg font-bold text-white shadow-lg shadow-brand/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                >
                  🔍 Jaanch karein
                </button>
                <div className="my-4 flex items-center gap-3 text-xs text-neutral-400">
                  <span className="h-px flex-1 bg-neutral-200" /> ya <span className="h-px flex-1 bg-neutral-200" />
                </div>
                <button
                  onClick={runDemo}
                  className="w-full rounded-2xl border border-brand/30 bg-brand-soft px-6 py-3 font-semibold text-brand transition hover:border-brand"
                >
                  ▶ Demo documents try karein
                </button>
              </div>
            </section>

            {/* How it works */}
            <section className="mt-20">
              <p className="text-center text-sm font-bold uppercase tracking-[0.2em] text-brand">Kaise kaam karta hai</p>
              <ol className="mt-8 grid gap-5 md:grid-cols-3">
                {[
                  ["📸", "1. Photo lein", "Visa, offer letter, contract, receipt ya agent ki WhatsApp chat — 5 documents tak."],
                  ["🧠", "2. Gemini jaanch karta hai", "Documents ka aapas mein farq, jaali nishaan, agent ka pressure, aur Google Search se company check."],
                  ["🗣️", "3. Urdu mein faisla", "Khatre ka score, sab se bare khatre saboot ke saath, aur agle 3 qadam — parhein ya sunein."],
                ].map(([i, t, s]) => (
                  <li key={t} className="rounded-3xl border border-black/5 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-2xl">{i}</span>
                    <p className="mt-4 text-lg font-bold">{t}</p>
                    <p className="mt-1 text-sm leading-relaxed text-neutral-600">{s}</p>
                  </li>
                ))}
              </ol>
            </section>

            {/* Privacy strip */}
            <section className="mt-10 flex flex-col items-start gap-4 rounded-3xl bg-foreground p-8 text-white md:flex-row md:items-center">
              <span className="text-3xl">🔒</span>
              <div className="flex-1">
                <p className="text-lg font-bold">Aap ke documents kabhi save nahi hote.</p>
                <p className="mt-1 text-sm text-white/70">
                  Community ke liye sirf company, agent aur masked phone number jaisi maloomat jaati hai — aap ka naam,
                  passport ya CNIC kabhi nahi.
                </p>
              </div>
            </section>
          </>
        )}

        {phase === "working" && (
          <section className="mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-[1fr_1.2fr]">
            <ScanningDocs files={files} />
            <div>
              <p className="mb-4 text-sm font-bold uppercase tracking-[0.2em] text-brand">Jaanch ho rahi hai…</p>
              <ProgressSteps state={steps} />
            </div>
          </section>
        )}

        {phase === "report" && result && (
          <div className="mx-auto max-w-3xl">
            <Report
              verdict={result.verdict}
              extraction={result.extraction}
              verify={result.verify}
              community={result.community}
              flags={result.flags ?? []}
              onReset={reset}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-black/5 py-6 text-center text-xs text-neutral-400">
        Visa Sach · Built with Gemini at an MLH hackathon · Sirf khatre ke nishaan, qanooni faisla nahi
      </footer>
    </div>
  );
}

// Stacked thumbnails of the uploaded documents with a scan line sweeping over them.
function ScanningDocs({ files }: { files: File[] }) {
  const urls = useMemo(() => files.slice(0, 3).map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : "")), [files]);
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="relative mx-auto h-80 w-60">
      {urls.map((u, i) => (
        <div
          key={i}
          className="absolute inset-0 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-xl"
          style={{ transform: `rotate(${(i - (urls.length - 1) / 2) * 6}deg) translateX(${(i - 1) * 14}px)` }}
        >
          {u ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={u} alt="" className="h-full w-full object-cover object-top" />
          ) : (
            <div className="flex h-full items-center justify-center text-5xl">📄</div>
          )}
        </div>
      ))}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <div className="scan-line absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-brand/30 to-transparent" />
      </div>
    </div>
  );
}
