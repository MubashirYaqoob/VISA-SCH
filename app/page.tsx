"use client";

import { useState } from "react";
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
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <header className="mb-8 text-center">
        <p className="font-urdu text-4xl leading-[1.9] text-brand" dir="rtl">
          ویزا سچ
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight">Visa Sach</h1>
        <p className="mt-2 text-neutral-600">
          Baahar naukri ka offer mila? Paise dene se pehle apne documents check karein.
        </p>
      </header>

      {phase === "upload" && (
        <div className="space-y-5">
          <UploadZone files={files} onChange={setFiles} />

          <label className="flex items-start gap-3 rounded-xl bg-white p-4 text-sm shadow-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#0f6b4f]"
            />
            <span>
              Main samajhta/samajhti hoon ke documents jaanch ke liye Google Gemini ko bheje jayenge aur{" "}
              <b>save nahi honge</b>. Maine apna <b>passport aur CNIC number chhupa diya</b> hai.
            </span>
          </label>

          {error && <p className="rounded-xl bg-danger-soft p-3 text-sm text-danger">⚠️ {error}</p>}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              disabled={!files.length || !consent}
              onClick={() => run(files)}
              className="flex-1 rounded-full bg-brand px-6 py-3 text-lg font-bold text-white shadow disabled:cursor-not-allowed disabled:opacity-40"
            >
              🔍 Jaanch karein
            </button>
            <button
              onClick={runDemo}
              className="rounded-full border border-brand bg-white px-6 py-3 font-semibold text-brand"
            >
              ▶ Demo documents try karein
            </button>
          </div>

          <ul className="grid gap-3 pt-4 text-sm sm:grid-cols-3">
            {[
              ["🧾", "Documents ka aapas mein farq", "Company, tankhwah, job — sab milata hai"],
              ["🌐", "Online tasdeeq", "Google Search se company aur agent check"],
              ["🗣️", "Asaan Urdu", "Faisla parh bhi sakte hain, sun bhi sakte hain"],
            ].map(([i, t, s]) => (
              <li key={t} className="rounded-xl bg-white p-4 shadow-sm">
                <p className="text-2xl">{i}</p>
                <p className="mt-1 font-semibold">{t}</p>
                <p className="text-neutral-500">{s}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {phase === "working" && <ProgressSteps state={steps} />}

      {phase === "report" && result && (
        <Report
          verdict={result.verdict}
          extraction={result.extraction}
          verify={result.verify}
          community={result.community}
          flags={result.flags ?? []}
          onReset={reset}
        />
      )}
    </main>
  );
}
