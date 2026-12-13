import { callProvider, normalizeToLLMError } from "../src/lib/ai/client";
import { getAIConfig, loadProjectEnv, type LLMProviderConfig } from "../src/lib/ai/config";

function getHostname(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname;
  } catch {
    return "invalid-url";
  }
}

async function checkSingleProvider(label: string, config: LLMProviderConfig): Promise<boolean> {
  const host = getHostname(config.baseUrl);
  try {
    await callProvider("Reply with the single word OK", config, {
      systemPrompt: "Reply with the single word OK.",
    });
    console.log(`${label} (${host}, timeout=${config.timeoutMs}ms): PASS`);
    return true;
  } catch (error) {
    const llmError = normalizeToLLMError(error);
    console.log(`${label} (${host}, timeout=${config.timeoutMs}ms): ${llmError.type}`);
    return false;
  }
}

async function main(): Promise<void> {
  loadProjectEnv();

  let config;
  try {
    config = getAIConfig();
  } catch {
    console.log("config: invalid_config");
    process.exitCode = 1;
    return;
  }

  let primaryOk = false;
  if (config.primary) {
    primaryOk = await checkSingleProvider("primary", config.primary);
  } else {
    console.log("primary: missing_key (not configured)");
  }

  let fallbackOk = false;
  if (config.fallback) {
    fallbackOk = await checkSingleProvider("fallback", config.fallback);
  } else {
    console.log("fallback: missing_key (not configured)");
  }

  if (!primaryOk && !fallbackOk) {
    process.exitCode = 1;
  }
}

main().catch(() => {
  console.log("check:llm: network_error");
  process.exitCode = 1;
});
