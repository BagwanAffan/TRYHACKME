# BriefReady Project Specification

PRODUCT: The user pastes ONE project request (from chat/email). The app returns a review that labels each point as Confirmed, Unclear or Missing, quotes the client's exact words for Confirmed and Unclear points, and generates an editable brief, a deliverables checklist, and prioritised client questions. Rule: never present an assumption as fact. Unknown fields must say "To be confirmed". No integrations, no database, no accounts, nothing stored.

STACK: Next.js (App Router) + TypeScript + Tailwind CSS, Zod for validation, Vitest for tests, deploy on Vercel. One server API route: POST /api/analyze.

CORE DATA TYPE (use everywhere):

```ts
Finding = {
  id: string,
  label: "confirmed" | "unclear" | "missing",
  category: "deliverable" | "feature" | "constraint" | "date" | "responsibility" | "style" | "decision",
  title: string,            // short, e.g. "Online ordering"
  quote: string | null,     // exact substring from the request; null only when label is "missing"
  start: number | null, end: number | null,  // character offsets of the quote in the request
  reason: string,           // why unclear/missing, e.g. "'ASAP' gives no date"
  source: "rule" | "ai",
  priority: 1 | 2 | 3       // 1 = ask first
}
AnalyzeResult = { findings: Finding[], mode: "ai" | "rules-only" }
```
