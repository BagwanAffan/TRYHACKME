import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyze/route";
import { resetRateLimitStore } from "@/lib/rate-limit";
import { AnalyzeResultSchema, MAX_REQUEST_CHARS } from "@/lib/schemas";

function makeRequest(body: unknown, ip = "203.0.113.10"): Request {
  return new Request("http://localhost:3000/api/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/analyze", () => {
  const originalKey = process.env.LLM_API_KEY;
  const originalFallbackKey = process.env.LLM_FALLBACK_API_KEY;

  beforeEach(() => {
    resetRateLimitStore();
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_FALLBACK_API_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalKey !== undefined) {
      process.env.LLM_API_KEY = originalKey;
    } else {
      delete process.env.LLM_API_KEY;
    }
    if (originalFallbackKey !== undefined) {
      process.env.LLM_FALLBACK_API_KEY = originalFallbackKey;
    } else {
      delete process.env.LLM_FALLBACK_API_KEY;
    }
  });

  it("returns 400 for invalid JSON", async () => {
    const res = await POST(makeRequest("{bad json"));
    expect(res.status).toBe(400);
  });

  it("returns 400 for empty or whitespace-only requestText", async () => {
    const res = await POST(makeRequest({ requestText: "   " }));
    expect(res.status).toBe(400);
  });

  it("returns 400 when requestText exceeds 5000 characters", async () => {
    const tooLong = "a".repeat(MAX_REQUEST_CHARS + 1);
    const res = await POST(makeRequest({ requestText: tooLong }));
    expect(res.status).toBe(400);
  });

  it("returns 200 with AnalyzeResult and never logs request text", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const secretText = "Build a modern website for Acme Secret Project quickly";
    const res = await POST(makeRequest({ requestText: secretText }));
    expect(res.status).toBe(200);

    const data = (await res.json()) as unknown;
    const parsed = AnalyzeResultSchema.safeParse(data);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.mode).toBe("rules-only");
      expect(parsed.data.provider).toBe("none");
    }

    expect(logSpy).not.toHaveBeenCalled();
    expect(infoSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("supports stage='rules' for instant rules-only responses", async () => {
    const res = await POST(
      makeRequest({ requestText: "Build a modern website quickly.", stage: "rules" }),
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as unknown;
    const parsed = AnalyzeResultSchema.safeParse(data);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.mode).toBe("rules-only");
      expect(parsed.data.provider).toBe("none");
      expect(parsed.data.findings.every((f) => f.source === "rule")).toBe(true);
    }
  });

  it("enforces per-IP rate limiting", async () => {
    const ip = "198.51.100.42";
    for (let i = 0; i < 20; i += 1) {
      const ok = await POST(makeRequest({ requestText: "Build a website" }, ip));
      expect(ok.status).toBe(200);
    }

    const blocked = await POST(makeRequest({ requestText: "Build a website" }, ip));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();

    // Another IP is unaffected
    const otherIp = await POST(makeRequest({ requestText: "Build a website" }, "198.51.100.99"));
    expect(otherIp.status).toBe(200);
  });
});
