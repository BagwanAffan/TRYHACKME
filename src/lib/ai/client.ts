import { getAIConfig, type LLMProviderConfig, type LLMProviderRole } from "./config";

const DEFAULT_SYSTEM_PROMPT =
  "You are a careful requirements reviewer. Return ONLY a valid JSON object matching the requested schema.";

export type { LLMProviderConfig, LLMProviderRole };

export type LLMErrorType =
  | "missing_config"
  | "missing_key"
  | "invalid_config"
  | "auth_error"
  | "model_not_found"
  | "rate_limited"
  | "empty_response"
  | "timeout"
  | "bad_json"
  | "schema_mismatch"
  | "network_error";

export interface CallLLMOptions {
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  systemPrompt?: string;
  providers?: readonly LLMProviderConfig[];
}

export class LLMError extends Error {
  readonly type: LLMErrorType;
  readonly status?: number;

  constructor(type: LLMErrorType, message: string, status?: number) {
    super(message);
    this.name = "LLMError";
    this.type = type;
    this.status = status;
  }
}

function buildCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  return trimmed.endsWith("/chat/completions") ? trimmed : `${trimmed}/chat/completions`;
}

function buildHeaders(config: LLMProviderConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${config.apiKey}`,
    "Content-Type": "application/json",
    ...config.extraHeaders,
  };
}

async function classifyHttpError(response: Response): Promise<LLMError> {
  const status = response.status;

  if (status === 401 || status === 403) {
    return new LLMError("auth_error", `Authentication failed (${status}).`, status);
  }
  if (status === 404) {
    return new LLMError("model_not_found", `Model not found (${status}).`, status);
  }
  if (status === 429) {
    return new LLMError("rate_limited", `Rate limited (${status}).`, status);
  }

  if (status === 400) {
    try {
      const data = (await response.json()) as { error?: { message?: string; code?: string } };
      const msg = `${data?.error?.code ?? ""} ${data?.error?.message ?? ""}`.toLowerCase();
      if (msg.includes("model")) {
        return new LLMError("model_not_found", "Model not found (400).", status);
      }
    } catch {
      // Ignore error body parse failures.
    }
  }

  return new LLMError("network_error", `LLM request failed (${status}).`, status);
}

export async function callProvider(
  prompt: string,
  config: LLMProviderConfig,
  options: { timeoutMs?: number; fetchFn?: typeof fetch; systemPrompt?: string } = {},
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new LLMError("missing_key", "LLM API key is not configured.");
  }

  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  const fetchFn = options.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(buildCompletionsUrl(config.baseUrl), {
      method: "POST",
      headers: buildHeaders(config),
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        temperature: 0,
        max_tokens: 2500,
        ...(config.extraBody ?? {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw await classifyHttpError(response);
    }

    let json: unknown;
    try {
      json = (await response.json()) as unknown;
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        throw new LLMError(
          "timeout",
          "LLM request timed out while reading response.",
          response.status,
        );
      }
      throw new LLMError("bad_json", "Invalid JSON returned by LLM API.", response.status);
    }

    const parsed = json as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = parsed?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new LLMError(
        "empty_response",
        "LLM response missing choices[0].message.content.",
        response.status,
      );
    }

    return content;
  } catch (error) {
    if (error instanceof LLMError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new LLMError("timeout", "LLM request timed out.");
    }
    throw new LLMError("network_error", "LLM network request failed.");
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeToLLMError(error: unknown): LLMError {
  if (error instanceof LLMError) {
    return error;
  }
  return new LLMError("network_error", "Unexpected LLM error.");
}

export function resolveConfiguredProviders(
  overrideProviders?: readonly LLMProviderConfig[],
): LLMProviderConfig[] {
  if (overrideProviders) {
    return [...overrideProviders];
  }

  try {
    const config = getAIConfig();
    return [config.primary, config.fallback].filter(
      (item): item is LLMProviderConfig => item !== null,
    );
  } catch {
    throw new LLMError("invalid_config", "LLM environment configuration is invalid.");
  }
}

export async function callLLMWithProvider(
  prompt: string,
  options: CallLLMOptions = {},
): Promise<{ text: string; provider: LLMProviderRole }> {
  const providers = resolveConfiguredProviders(options.providers);
  if (providers.length === 0) {
    throw new LLMError("missing_key", "LLM API key is not configured.");
  }

  let lastError: LLMError = new LLMError("missing_key", "LLM API key is not configured.");

  for (const provider of providers) {
    try {
      const text = await callProvider(prompt, provider, {
        timeoutMs: options.timeoutMs,
        fetchFn: options.fetchFn,
        systemPrompt: options.systemPrompt,
      });
      return { text, provider: provider.role };
    } catch (error) {
      lastError = normalizeToLLMError(error);
    }
  }

  throw lastError;
}

export async function callLLM(prompt: string, options: CallLLMOptions = {}): Promise<string> {
  const result = await callLLMWithProvider(prompt, options);
  return result.text;
}
