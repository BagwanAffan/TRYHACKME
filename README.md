# BriefReady

Live demo: <add link after deployment>

Solo project built by Affan.

## Problem & Who It's For

Freelancers, student builders, and small agencies often receive messy project requests in chat messages or emails—filled with vague adjectives ("modern", "ASAP", "simple") and missing critical decisions (page counts, content ownership, payment methods, budget, or definition of done). Turning those messages into a clear brief usually takes manual back-and-forth and risks assuming details the client never agreed to.

**BriefReady** helps solo developers and freelancers review a single client request before committing to scope or timelines.

## What It Does

1. **Paste one request** (from chat or email) into the review workspace (up to 5,000 characters), or choose one of 5 built-in samples from the **"Try an example"** dropdown.
2. **Side-by-side review**:
   - **Left column:** displays the original text verbatim with interactive green (**Confirmed**) and amber (**Unclear**) highlights linked to exact character offsets.
   - **Right column:** groups findings into **Confirmed**, **Unclear**, and **Missing** cards with text-labelled badges, exact client quotes (or `"Not mentioned in the request"` for missing items), reasons, and `"rule"` / `"AI"` source tags, plus click-to-scroll in both directions and a readiness estimate badge.
3. **Three editable output tabs** (edits survive switching tabs):
   - **Draft brief:** a strict template-based Markdown brief built **only** from confirmed findings; every unresolved field reads `"To be confirmed"`, and unclear points appear under **Needs clarification** with the client's exact words.
   - **Deliverables checklist:** checkable and editable items from confirmed deliverables/features plus `"To be confirmed"` items for missing decisions.
   - **Questions for client:** priority-ranked questions (`P1`–`P3`) with `"Why it matters"` explanations, inline editing, up/down reordering, deletion, copy as plain text / WhatsApp message / email (with clipboard fallback), and `.md` download.

## Screenshots

- Desktop: [Review screen](./docs/screenshots/review-desktop.png), [Draft brief tab](./docs/screenshots/brief-desktop.png), [Questions tab](./docs/screenshots/questions-desktop.png)
- Mobile (375px): [Review screen](./docs/screenshots/review-mobile.png), [Draft brief tab](./docs/screenshots/brief-mobile.png), [Questions tab](./docs/screenshots/questions-mobile.png)

## How to Run Locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. (Optional) Copy `.env.example` to `.env.local` and configure an OpenAI-compatible primary provider (plus an optional fallback provider) for AI-assisted mode. Without `LLM_API_KEY` and `LLM_FALLBACK_API_KEY`, BriefReady runs offline in **Rules only** mode:

   ```bash
   cp .env.example .env.local
   ```

3. Verify your configured providers without printing any secrets:

   ```bash
   npm run check:llm
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

5. Run formatting, linting, typecheck, tests, and production build:

   ```bash
   npm run format:check
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```

## Environment Variables

All environment variables are server-side only (never prefixed with `NEXT_PUBLIC_`).

| Variable                  | Required                    | Example Value                                             | Description                                               |
| ------------------------- | --------------------------- | --------------------------------------------------------- | --------------------------------------------------------- |
| `LLM_API_KEY`             | Optional                    | `sk-or-v1-example-key`                                    | Primary OpenAI-compatible provider API key                |
| `LLM_BASE_URL`            | With `LLM_API_KEY`          | `https://openrouter.ai/api/v1`                            | Primary OpenAI-compatible base URL                        |
| `LLM_API_KEY`             | Optional                    | `AIzaSyExampleKey`                                        | Primary OpenAI-compatible provider API key                |
| `LLM_BASE_URL`            | With `LLM_API_KEY`          | `https://generativelanguage.googleapis.com/v1beta/openai` | Primary OpenAI-compatible base URL                        |
| `LLM_MODEL`               | With `LLM_API_KEY`          | `gemini-2.5-flash`                                        | Primary model identifier                                  |
| `LLM_FALLBACK_API_KEY`    | Optional                    | `sk-or-v1-example-key`                                    | Fallback OpenAI-compatible provider API key               |
| `LLM_FALLBACK_BASE_URL`   | With `LLM_FALLBACK_API_KEY` | `https://openrouter.ai/api/v1`                            | Fallback OpenAI-compatible base URL                       |
| `LLM_FALLBACK_MODEL`      | With `LLM_FALLBACK_API_KEY` | `openrouter/free`                                         | Fallback model identifier                                 |
| `LLM_TIMEOUT_MS`          | Optional                    | `12000`                                                   | Primary provider request timeout in ms (default `12000`)  |
| `LLM_FALLBACK_TIMEOUT_MS` | Optional                    | `25000`                                                   | Fallback provider request timeout in ms (default `25000`) |

### Serverless Timeout Budget

`POST /api/analyze` sets `export const maxDuration = 60` (60 seconds). The default timeouts are `12000` ms (`12s`) for the primary provider and `25000` ms (`25s`) for the fallback provider, wrapped in a hard `45000` ms (`45s`) overall AI deadline (`<= 60s`) so a slow provider never triggers a platform timeout kill and always returns a clean `rules-only` result with `"AI timed out"`.

### Model Choice & Benchmark Results

`npm run bench:models` (`scripts/bench-models.ts`) evaluated configured models, 8 OpenRouter `:free` text models, and Google Gemini candidates on the bakery example (`2` runs each, `45s` timeout):

| Provider Host                       | Candidate Model                                | Success Rate | Median Seconds | Kept / Dropped | Outcome                          |
| ----------------------------------- | ---------------------------------------------- | ------------ | -------------- | -------------- | -------------------------------- |
| `generativelanguage.googleapis.com` | `gemini-2.5-flash` (`reasoning_effort="none"`) | **100%**     | **4.27s**      | 8 / 0          | Chosen as **Primary**            |
| `generativelanguage.googleapis.com` | `gemini-3.8-flash` (`reasoning_effort="none"`) | 50%          | 7.23s          | 8 / 0          | `http_429`, `ok`                 |
| `openrouter.ai`                     | `openrouter/free`                              | 50%          | 35.79s         | 6 / 0          | Chosen as **Fallback**           |
| `openrouter.ai`                     | `google/gemma-4-31b-it:free`                   | 0%           | 0.15s          | 0 / 0          | `rate_limited`                   |
| `openrouter.ai`                     | `google/gemma-4-26b-a4b-it:free`               | 0%           | 0.34s          | 0 / 0          | `rate_limited`                   |
| `openrouter.ai`                     | `scaledown/toolcall:free`                      | 0%           | 0.45s          | 0 / 0          | `model_not_found`                |
| `generativelanguage.googleapis.com` | `gemini-3.8-flash` (default)                   | 0%           | 1.51s          | 0 / 0          | `503`, `rate_limited`            |
| `openrouter.ai`                     | `liquid/lfm-3-1.7b:free`                       | 0%           | 4.84s          | 0 / 0          | `rate_limited`, `empty_response` |
| `openrouter.ai`                     | `meta/muse-ember-1.1:free`                     | 0%           | 9.36s          | 0 / 0          | `bad_json`                       |
| `openrouter.ai`                     | `nvidia/nemotron-3.5-lightning:free`           | 0%           | 17.07s         | 0 / 0          | `empty_response`                 |
| `openrouter.ai`                     | `~recursive/flint-latest:free`                 | 0%           | 45.01s         | 0 / 0          | `timeout`                        |
| `openrouter.ai`                     | `recursive/flint-v1.1:free`                    | 0%           | 45.01s         | 0 / 0          | `timeout`                        |

**Why:** Google `gemini-2.5-flash` with `reasoning_effort: "none"` (applied automatically in `src/lib/ai/config.ts` for `generativelanguage.googleapis.com`) achieved 100% reliability in `4.27s` median with zero dropped findings, whereas individual OpenRouter `:free` models were rate-limited or timed out; `openrouter/free` remains the best free fallback.

### Two-Stage Progressive Design

To keep the UI responsive regardless of LLM latency, submitting a request fires two parallel calls to `POST /api/analyze`:

1. **`stage: "rules"`** runs the deterministic rules engine and returns immediately (`<50ms`), displaying the highlighted text, findings cards, and editable tabs right away with `"AI is adding more findings..."`.
2. **`stage: "ai"`** runs AI extraction + the evidence verifier + semantic deduplication (capping AI-added missing items at 3) and merges verified AI findings into the visible review without resetting scroll, open tab, or any user edits. Stale-response guards discard responses from superseded analyses.

## Architecture

```text
Client Request (POST /api/analyze)
  │
  ├──► Zod Input Validation + Per-IP Rate Limiter
  │
  ├──► Rules Engine (src/lib/rules/)
  │      ├── vague-terms.ts   (94 vague terms from src/data/vague-terms.json)
  │      ├── patterns.ts      (dates, quantities, deliverables, features, responsibilities)
  │      └── missing.ts       (project-type detection + checklist packs in src/data/checklists/)
  │
  ├──► Optional AI Extraction (src/lib/ai/)
  │      ├── config.ts        (single Zod-validated env loader shared with check:llm)
  │      ├── client.ts        (OpenAI-compatible primary -> fallback, temp=0, max_tokens=2500)
  │      └── extract.ts       (fenced/{...}/[...] parser + lenient AI schema + 1-retry prompt)
  │            │
  │            ▼
  │      Evidence Verifier (src/lib/verify.ts)
  │        └── verifies quote in original text, recomputes offsets, downgrades unverified quotes
  │
  └──► Merge & Sort (src/lib/analyze.ts) ──► AnalyzeResult (mode: "ai" | "rules-only", provider: "primary" | "fallback" | "none")
                                                 │
                                                 ▼
                                    Template Brief, Checklist & Questions (src/lib/brief.ts)
```

## How the Evidence Verifier Works

AI models can misquote text, guess character offsets, or invent requirements that were never written. In `src/lib/verify.ts`, **every** `confirmed` or `unclear` finding returned by the LLM is checked against the original request text (case-insensitive, normalized whitespace):

- **If the quote is genuinely in the request:** BriefReady discards the model's `start`/`end` numbers, recomputes the true character offsets from the original string, and stores `text.slice(start, end)`.
- **If the quote cannot be found (or was fabricated):** BriefReady **downgrades** the finding to `unclear`, clears the fake quote (`quote: null`), and sets the reason to `"Could not be verified in the original text"`. Empty items are dropped.

Because the template brief (`src/lib/brief.ts`) only accepts `confirmed` findings into factual sections, an unverified AI claim can never appear as an agreed project fact.

## Three Key Improvements

1. **Evidence lock (`src/lib/verify.ts`):** Prevents hallucinated AI quotes or bad offsets from entering the brief or text highlights.
2. **Smart questions (`src/lib/brief.ts` + datasets):** Maps each vague term and missing checklist decision to a plain-English client question ranked by priority (`P1` first) with a `"Why it matters"` explanation.
3. **Project-type checklists (`src/data/checklists/`):** Detects `website`, `mobile-app`, `design`, `content`, or `general` requests via keyword scoring and checks domain-specific missing decisions (including conditional checks such as payment/checkout details for online ordering).

## Tech Stack

- **Framework:** Next.js (App Router) + React + TypeScript
- **Styling:** Tailwind CSS
- **Validation:** Zod
- **Testing:** Vitest
- **Linting / Formatting:** ESLint + Prettier
- **Deployment target:** Vercel

## AI Assistance Disclosure

- **During development:** AI coding assistants were used to help write, refactor, and review code and tests.
- **At runtime:** BriefReady optionally calls an external OpenAI-compatible LLM API (server-side only) for additional extraction. All AI output passes through the deterministic evidence verifier (`src/lib/verify.ts`) and Zod validation (`src/lib/schemas.ts`) before reaching the UI, and the app falls back to deterministic `rules-only` analysis with the specific reason shown when AI is unconfigured or fails.

## Privacy & Security

- **No storage, no accounts, no database:** Requests live only in browser memory for the current session.
- **Third-party AI notice:** In AI mode, the pasted request text is sent to your configured third-party AI provider for extraction; no keys or request text are logged or stored.
- **Server-only secrets:** All `LLM_*` variables are read strictly on the server and never exposed to the browser.
- **Input validation & rate limiting:** Requests are capped at 5,000 characters, validated with Zod, and rate-limited per IP in memory (`429` with `Retry-After`).
- **Safe rendering & prompt hardening:** User text is rendered as plain React text (no `dangerouslySetInnerHTML`), and the AI prompt wraps client text in `<CLIENT_REQUEST>` delimiters marked as untrusted data.

## Known Limitations

- **Tuned for English:** Rules, vague terms, and checklist packs target English project requests; non-English inputs fall back safely without crashing, but rule coverage is limited.
- **Heuristic rule extraction:** Unusual phrasing or domain-specific jargon may be missed in `rules-only` mode; please review all generated output before sending.
- **Automatic fallback:** If no provider is configured, a request times out, or an AI provider returns unreadable output, analysis falls back to `rules-only` mode with the reason surfaced in the UI.
- **In-memory rate limiting:** Per-IP request counts reset across server restarts or separate serverless instances.

## Roadmap

- Add automated browser/DOM accessibility and interaction tests (Playwright / Testing Library).
- Expand domain checklist packs (e.g. SaaS/API integrations, SEO/analytics audits).
- Support optional multi-language vague-term dictionaries.
