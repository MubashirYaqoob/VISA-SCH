export type StepState = "todo" | "active" | "done" | "skipped" | "error";

export const STEPS = [
  { id: "extract", label: "Documents parh rahe hain", sub: "Gemini vision" },
  { id: "rules", label: "Documents ka aapas mein farq dhoond rahe hain", sub: "Cross-check" },
  { id: "community", label: "Pehle ki shikayatein dekh rahe hain", sub: "Community data" },
  { id: "verify", label: "Company aur agent ko online check kar rahe hain", sub: "Google Search" },
  { id: "verdict", label: "Faisla bana rahe hain", sub: "Gemini reasoning" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

const ICON: Record<StepState, string> = {
  todo: "⬜",
  active: "⏳",
  done: "✅",
  skipped: "➖",
  error: "⚠️",
};

export function ProgressSteps({ state }: { state: Record<StepId, StepState> }) {
  return (
    <ol className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
      {STEPS.map((s) => (
        <li
          key={s.id}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
            state[s.id] === "active" ? "bg-brand-soft" : ""
          } ${state[s.id] === "todo" ? "opacity-50" : ""}`}
        >
          <span className={`text-xl ${state[s.id] === "active" ? "animate-pulse" : ""}`}>{ICON[state[s.id]]}</span>
          <span className="flex-1 font-medium">{s.label}</span>
          <span className="text-xs text-neutral-500">{s.sub}</span>
        </li>
      ))}
    </ol>
  );
}
