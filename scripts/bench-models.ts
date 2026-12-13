import path from "node:path";
import { createJiti } from "jiti";
import type { LLMProviderConfig } from "../src/lib/ai/config";
import type { Finding } from "../src/lib/schemas";

const jiti = createJiti(path.resolve(process.cwd(), "scripts/bench-models.ts"), {
  alias: { "@": path.resolve(process.cwd(), "src") },
});

const { callProvider, normalizeToLLMError } = jiti(
  "../src/lib/ai/client",
) as typeof import("../src/lib/ai/client");
const { getAIConfig, loadProjectEnv } = jiti(
  "../src/lib/ai/config",
) as typeof import("../src/lib/ai/config");
const { buildExtractionPrompt, parseAIFindingsResponse } = jiti(
  "../src/lib/ai/extract",
) as typeof import("../src/lib/ai/extract");
const { UNVERIFIED_QUOTE_REASON } = jiti(
  "../src/lib/schemas",
) as typeof import("../src/lib/schemas");
const { verifyFindings } = jiti("../src/lib/verify") as typeof import("../src/lib/verify");

const BAKERY_REQUEST =
  "We need a modern, simple website for our bakery with online ordering. ASAP please. Our logo is ready.";
const BENCH_TIMEOUT_MS = 45_000;
const RUNS_PER_MODEL = 2;

const SKIP_MODEL_REGEX =
  /(image|vision|vl\b|embed|rerank|audio|whisper|tts|speech|flux|sdxl|dall-e|sora)/i;

interface OpenRouterModelEntry {
  id: string;
  name?: string;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  context_length?: number;
}

interface Candidate {
  label: string;
  providerHost: string;
  config: LLMProviderConfig;
  extraBody?: Record<string, unknown>;
}

interface BenchResult {
  label: string;
  providerHost: string;
  model: string;
  successRate: number;
  medianSeconds: number;
  keptAvg: number;
  droppedAvg: number;
  notes: string[];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "unknown";
  }
}

function scoreOpenRouterCandidate(entry: OpenRouterModelEntry): number {
  const id = entry.id.toLowerCase();
  let score = 0;
  // Prefer fast instruct / non-reasoning / compact text models first.
  if (/(instruct|flash|mini|8b|9b|12b|20b|24b|27b|32b|70b)/i.test(id)) score += 3;
  if (/(llama-3|gemma-3|mistral|qwen|gpt-oss|step|nemotron-nano)/i.test(id)) score += 2;
  if (/(thinking|r1|reasoning|550b|405b)/i.test(id)) score -= 3;
  if (id === "openrouter/free") score -= 2;
  return score;
}

async function fetchTopOpenRouterFreeModels(limit = 8): Promise<string[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch("https://openrouter.ai/api/v1/models", {
        signal: controller.signal,
      });
      if (!res.ok) {
        return [];
      }
      const data = (await res.json()) as { data?: OpenRouterModelEntry[] };
      const freeText = (data.data ?? []).filter((m) => {
        if (!m.id || !m.id.endsWith(":free")) return false;
        const promptZero = m.pricing?.prompt === "0" || Number(m.pricing?.prompt) === 0;
        const compZero = m.pricing?.completion === "0" || Number(m.pricing?.completion) === 0;
        if (!promptZero || !compZero) return false;
        const text = `${m.id} ${m.name ?? ""}`;
        return !SKIP_MODEL_REGEX.test(text);
      });

      return freeText
        .sort((a, b) => scoreOpenRouterCandidate(b) - scoreOpenRouterCandidate(a))
        .slice(0, limit)
        .map((m) => m.id);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

async function callCandidateOnce(prompt: string, candidate: Candidate): Promise<string> {
  if (!candidate.extraBody) {
    return callProvider(prompt, candidate.config, { timeoutMs: BENCH_TIMEOUT_MS });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BENCH_TIMEOUT_MS);
  const url = candidate.config.baseUrl.endsWith("/chat/completions")
    ? candidate.config.baseUrl
    : `${candidate.config.baseUrl}/chat/completions`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${candidate.config.apiKey}`,
        "Content-Type": "application/json",
        ...candidate.config.extraHeaders,
      },
      body: JSON.stringify({
        model: candidate.config.model,
        messages: [
          {
            role: "system",
            content:
              "You are a careful requirements reviewer. Return ONLY a valid JSON object matching the requested schema.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0,
        max_tokens: 2500,
        ...candidate.extraBody,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`http_${res.status}`);
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("empty_response");
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

async function benchmarkCandidate(candidate: Candidate): Promise<BenchResult> {
  const prompt = buildExtractionPrompt(BAKERY_REQUEST);
  const durations: number[] = [];
  const keptCounts: number[] = [];
  const droppedCounts: number[] = [];
  const notes: string[] = [];
  let successes = 0;

  for (let i = 0; i < RUNS_PER_MODEL; i += 1) {
    const t0 = Date.now();
    try {
      const raw = await callCandidateOnce(prompt, candidate);
      const parsed: Finding[] = parseAIFindingsResponse(raw);
      const verified = verifyFindings(BAKERY_REQUEST, parsed);
      const kept = verified.filter((f) => f.reason !== UNVERIFIED_QUOTE_REASON).length;
      const droppedOrDowngraded = parsed.length - kept;

      successes += 1;
      durations.push((Date.now() - t0) / 1000);
      keptCounts.push(kept);
      droppedCounts.push(Math.max(0, droppedOrDowngraded));
      notes.push("ok");
    } catch (err) {
      durations.push((Date.now() - t0) / 1000);
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "timeout"
          : normalizeToLLMError(err).type !== "network_error"
            ? normalizeToLLMError(err).type
            : err instanceof Error
              ? err.message
              : "error";
      notes.push(msg);
    }
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 0 : Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1));

  return {
    label: candidate.label,
    providerHost: candidate.providerHost,
    model: candidate.config.model,
    successRate: Math.round((successes / RUNS_PER_MODEL) * 100),
    medianSeconds: Number(median(durations).toFixed(2)),
    keptAvg: avg(keptCounts),
    droppedAvg: avg(droppedCounts),
    notes,
  };
}

async function main(): Promise<void> {
  loadProjectEnv();
  const cfg = getAIConfig();
  const providers = [cfg.primary, cfg.fallback].filter((p): p is LLMProviderConfig => p !== null);

  const openRouterProvider = providers.find((p) => getHostname(p.baseUrl).includes("openrouter"));
  const googleProvider = providers.find((p) =>
    getHostname(p.baseUrl).includes("generativelanguage.googleapis.com"),
  );

  const candidates: Candidate[] = [];
  const seen = new Set<string>();

  const addCandidate = (
    label: string,
    provider: LLMProviderConfig,
    model: string,
    extraBody?: Record<string, unknown>,
  ) => {
    const key = `${getHostname(provider.baseUrl)}|${model}|${JSON.stringify(extraBody ?? {})}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({
      label,
      providerHost: getHostname(provider.baseUrl),
      config: { ...provider, model, timeoutMs: BENCH_TIMEOUT_MS },
      extraBody,
    });
  };

  // (c) Configured models first in list
  if (cfg.primary) {
    addCandidate(`configured-primary (${cfg.primary.model})`, cfg.primary, cfg.primary.model);
  }
  if (cfg.fallback) {
    addCandidate(`configured-fallback (${cfg.fallback.model})`, cfg.fallback, cfg.fallback.model);
  }

  // (a) OpenRouter :free text models
  if (openRouterProvider) {
    const freeModels = await fetchTopOpenRouterFreeModels(8);
    for (const modelId of freeModels) {
      addCandidate(`openrouter: ${modelId}`, openRouterProvider, modelId);
    }
  }

  // (b) Google gemini-3.8-flash + gemini-2.5-flash (default + lowest reasoning_effort)
  if (googleProvider) {
    addCandidate(
      "google: gemini-2.5-flash (reasoning_effort=none)",
      googleProvider,
      "gemini-2.5-flash",
      {
        reasoning_effort: "none",
      },
    );
    addCandidate("google: gemini-3.8-flash (default)", googleProvider, "gemini-3.8-flash");
    addCandidate(
      "google: gemini-3.8-flash (reasoning_effort=none)",
      googleProvider,
      "gemini-3.8-flash",
      {
        reasoning_effort: "none",
      },
    );
  }

  console.log(
    `Benchmarking ${candidates.length} candidates (${RUNS_PER_MODEL} runs each, ${BENCH_TIMEOUT_MS}ms timeout)...`,
  );

  const results: BenchResult[] = [];
  for (const candidate of candidates) {
    const res = await benchmarkCandidate(candidate);
    results.push(res);
    console.log(
      `Done: ${res.providerHost} | ${res.label} -> ${res.successRate}% | ${res.medianSeconds}s | kept=${res.keptAvg} dropped=${res.droppedAvg} | notes=${res.notes.join(",")}`,
    );
  }

  results.sort((a, b) => {
    if (b.successRate !== a.successRate) return b.successRate - a.successRate;
    return a.medianSeconds - b.medianSeconds;
  });

  console.log("\n=== BENCHMARK RESULTS (SORTED) ===");
  for (const r of results) {
    console.log(
      `${String(r.successRate).padStart(3)}% | ${String(r.medianSeconds).padStart(6)}s | kept=${r.keptAvg} dropped=${r.droppedAvg} | ${r.providerHost} | ${r.label} | [${r.notes.join(", ")}]`,
    );
  }
}

main().catch((err) => {
  console.error("Benchmark failed:", err instanceof Error ? err.message : "unknown");
  process.exitCode = 1;
});
