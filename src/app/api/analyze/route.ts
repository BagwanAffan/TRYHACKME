import { NextResponse } from "next/server";
import { analyze, analyzeRulesOnly } from "@/lib/analyze";
import { checkRateLimit } from "@/lib/rate-limit";
import { AnalyzeRequestSchema } from "@/lib/schemas";

export const maxDuration = 60;

function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = AnalyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Invalid request payload.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const stage = parsed.data.stage ?? "full";
    const result =
      stage === "rules"
        ? analyzeRulesOnly(parsed.data.requestText)
        : await analyze(parsed.data.requestText);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Unable to analyze request." }, { status: 500 });
  }
}
