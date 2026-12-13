import { describe, expect, it } from "vitest";
import {
  DEFAULT_FALLBACK_TIMEOUT_MS,
  DEFAULT_PRIMARY_TIMEOUT_MS,
  getAIConfig,
  normalizeBaseUrl,
  normalizeEnvValue,
} from "@/lib/ai/config";

describe("AI config loader", () => {
  it("trims whitespace, strips surrounding quotes, and removes trailing slashes", () => {
    expect(normalizeEnvValue('  "sk-test-123"  ')).toBe("sk-test-123");
    expect(normalizeEnvValue("  'gemini-2.5-flash' ")).toBe("gemini-2.5-flash");
    expect(normalizeBaseUrl(' "https://openrouter.ai/api/v1/" ')).toBe(
      "https://openrouter.ai/api/v1",
    );
    expect(normalizeBaseUrl("https://generativelanguage.googleapis.com/v1beta/openai///")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
  });

  it("returns null providers when API keys are empty", () => {
    const config = getAIConfig({});
    expect(config.primary).toBeNull();
    expect(config.fallback).toBeNull();
  });

  it("parses primary and fallback in configured order with separate default timeouts", () => {
    const config = getAIConfig({
      LLM_API_KEY: ' "sk-or-primary" ',
      LLM_BASE_URL: " https://openrouter.ai/api/v1/ ",
      LLM_MODEL: ' "openai/gpt-4o-mini" ',
      LLM_FALLBACK_API_KEY: "AIza-fallback",
      LLM_FALLBACK_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      LLM_FALLBACK_MODEL: "gemini-2.5-flash",
    });

    expect(config.primary?.role).toBe("primary");
    expect(config.primary?.baseUrl).toBe("https://openrouter.ai/api/v1");
    expect(config.primary?.timeoutMs).toBe(DEFAULT_PRIMARY_TIMEOUT_MS);
    expect(config.primary?.extraHeaders["X-Title"]).toBe("BriefReady");

    expect(config.fallback?.role).toBe("fallback");
    expect(config.fallback?.baseUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
    expect(config.fallback?.timeoutMs).toBe(DEFAULT_FALLBACK_TIMEOUT_MS);
    expect(config.fallback?.extraHeaders).toEqual({});
    expect(config.fallback?.extraBody).toEqual({ reasoning_effort: "none" });
  });

  it("supports custom LLM_TIMEOUT_MS and LLM_FALLBACK_TIMEOUT_MS", () => {
    const config = getAIConfig({
      LLM_API_KEY: "sk-1",
      LLM_BASE_URL: "https://openrouter.ai/api/v1",
      LLM_MODEL: "openai/gpt-4o-mini",
      LLM_TIMEOUT_MS: "12000",
      LLM_FALLBACK_API_KEY: "sk-2",
      LLM_FALLBACK_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai",
      LLM_FALLBACK_MODEL: "gemini-2.5-flash",
      LLM_FALLBACK_TIMEOUT_MS: "50000",
    });

    expect(config.primary?.timeoutMs).toBe(12_000);
    expect(config.fallback?.timeoutMs).toBe(50_000);
  });

  it("rejects invalid base URLs or non-positive timeouts via Zod", () => {
    expect(() =>
      getAIConfig({
        LLM_API_KEY: "sk-1",
        LLM_BASE_URL: "not-a-url",
        LLM_MODEL: "gpt-4o-mini",
      }),
    ).toThrow();

    expect(() =>
      getAIConfig({
        LLM_API_KEY: "sk-1",
        LLM_BASE_URL: "https://openrouter.ai/api/v1",
        LLM_MODEL: "gpt-4o-mini",
        LLM_TIMEOUT_MS: "-5",
      }),
    ).toThrow();
  });
});
