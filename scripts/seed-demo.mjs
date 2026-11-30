// Seeds FICTIONAL prior checks so the demo can show the community badge.
// Only the invented demo entities (Quickfly Overseas, Zarqa-Sahra, 0300-1234567) are used.
// Usage (dev server running): node scripts/seed-demo.mjs [baseUrl]
const base = process.argv[2] || "http://localhost:3000";

const agent = { kind: "agent", value: "QUICKFLY OVERSEAS" };
const phone = { kind: "phone", value: "0300-1234567" };
const company = { kind: "company", value: "ZARQA-SAHRA TRADING L.L.C" };

const seeds = [
  { entities: [agent, phone], verdict: "HIGH_RISK", score: 88, job: "Heavy Driver", flags: ["PERSONAL_PAYMENT", "AGENT_PRESSURE"] },
  { entities: [agent, phone, company], verdict: "HIGH_RISK", score: 92, job: "Driver", flags: ["COMPANY_MISMATCH", "FREE_EMAIL"] },
  { entities: [agent], verdict: "HIGH_RISK", score: 76, job: "Electrician", flags: ["NO_OEP_LICENCE", "AGENT_PRESSURE"] },
  { entities: [phone], verdict: "HIGH_RISK", score: 81, job: "Labour", flags: ["PERSONAL_PAYMENT"] },
  { entities: [agent, company], verdict: "CAUTION", score: 45, job: "Driver", flags: ["NO_OEP_LICENCE"] },
];

for (const s of seeds) {
  const res = await fetch(`${base}/api/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      entities: s.entities,
      verdict: { risk_score: s.score, verdict: s.verdict },
      flag_ids: s.flags,
      extraction: { documents: [{ country: "United Arab Emirates", job_title: s.job }] },
    }),
  });
  console.log(s.verdict, s.entities.map((e) => e.value).join(", "), "->", res.status, await res.text());
}
