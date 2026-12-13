import { loadEnvConfig } from "@next/env";
import { z } from "zod";

export const DEFAULT_PRIMARY_TIMEOUT_MS = 12_000;
export const DEFAULT_FALLBACK_TIMEOUT_MS = 25_000;
export const HARD_AI_DEADLINE_MS = 45_000;

export const ProviderRoleSchema = z.enum(["primary", "fallback"]);
export type LLMProviderRole = z.infer<typeof ProviderRoleSchema>;

export const ProviderConfigSchema = z.object({
  role: ProviderRoleSchema,
  apiKey: z.string().min(1),
  baseUrl: z
    .string()
    .url()
    .refine((value) => value.startsWith("http://") || value.startsWith("https://"), {
      message: "Base URL must start with http:// or https://",
    }),
  model: z.string().min(1),
  timeoutMs: z.number().int().positive(),
  extraHeaders: z.record(z.string(), z.string()),
  extraBody: z.record(z.string(), z.unknown()).default({}),
});

export type LLMProviderConfig = z.infer<typeof ProviderConfigSchema>;

export const AIConfigSchema = z.object({
  primary: ProviderConfigSchema.nullable(),
  fallback: ProviderConfigSchema.nullable(),
});

export type AIConfig = z.infer<typeof AIConfigSchema>;

export function normalizeEnvValue(raw: string | undefined): string {
  let value = (raw ?? "").trim();
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

export function normalizeBaseUrl(raw: string | undefined): string {
  return normalizeEnvValue(raw).replace(/\/+$/, "");
}

function parseTimeoutMs(raw: string | undefined, defaultMs: number): number {
  const cleaned = normalizeEnvValue(raw);
  if (!cleaned) {
    return defaultMs;
  }
  return z.coerce.number().int().positive().parse(cleaned);
}

function buildExtraHeaders(baseUrl: string): Record<string, string> {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    if (hostname === "openrouter.ai" || hostname.endsWith(".openrouter.ai")) {
      return {
        "HTTP-Referer": "https://briefready.vercel.app",
        "X-Title": "BriefReady",
      };
    }
  } catch {
    // Zod URL validation below handles invalid URLs.
  }
  return {};
}

function buildExtraBody(baseUrl: string, model: string): Record<string, unknown> {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    if (
      hostname === "generativelanguage.googleapis.com" &&
      model.toLowerCase().includes("gemini")
    ) {
      return { reasoning_effort: "none" };
    }
  } catch {
    // Zod URL validation below handles invalid URLs.
  }
  return {};
}

function parseProviderSlot(
  role: LLMProviderRole,
  rawKey: string | undefined,
  rawBaseUrl: string | undefined,
  rawModel: string | undefined,
  rawTimeoutMs: string | undefined,
  defaultTimeoutMs: number,
): LLMProviderConfig | null {
  const apiKey = normalizeEnvValue(rawKey);
  if (!apiKey) {
    return null;
  }

  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  const model = normalizeEnvValue(rawModel);
  const timeoutMs = parseTimeoutMs(rawTimeoutMs, defaultTimeoutMs);

  return ProviderConfigSchema.parse({
    role,
    apiKey,
    baseUrl,
    model,
    timeoutMs,
    extraHeaders: buildExtraHeaders(baseUrl),
    extraBody: buildExtraBody(baseUrl, model),
  });
}

export function loadProjectEnv(projectDir: string = process.cwd()): void {
  loadEnvConfig(projectDir, process.env.NODE_ENV !== "production");
}

export function getAIConfig(env: Record<string, string | undefined> = process.env): AIConfig {
  const primary = parseProviderSlot(
    "primary",
    env.LLM_API_KEY,
    env.LLM_BASE_URL,
    env.LLM_MODEL,
    env.LLM_TIMEOUT_MS,
    DEFAULT_PRIMARY_TIMEOUT_MS,
  );

  const fallback = parseProviderSlot(
    "fallback",
    env.LLM_FALLBACK_API_KEY,
    env.LLM_FALLBACK_BASE_URL,
    env.LLM_FALLBACK_MODEL,
    env.LLM_FALLBACK_TIMEOUT_MS,
    DEFAULT_FALLBACK_TIMEOUT_MS,
  );

  return AIConfigSchema.parse({ primary, fallback });
}
