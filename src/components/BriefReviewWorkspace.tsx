"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  buildBrief,
  buildChecklist,
  buildQuestions,
  type ChecklistItemState,
  type ClientQuestion,
} from "@/lib/brief";
import {
  AnalyzeResultSchema,
  MAX_REQUEST_CHARS,
  type AnalyzeResult,
  type FallbackReason,
} from "@/lib/schemas";
import { FindingsPanel } from "@/components/FindingsPanel";
import { HighlightedRequest } from "@/components/HighlightedRequest";
import { PasteRequestForm } from "@/components/PasteRequestForm";
import { ReviewTabs, type OutputTabId } from "@/components/ReviewTabs";

function formatFallbackMessage(reason?: FallbackReason): string {
  switch (reason) {
    case "missing_config":
    case "missing_key":
      return "AI is not configured — running deterministic offline checks.";
    case "timeout":
      return "AI timed out — running deterministic offline checks.";
    case "bad_json":
    case "schema_mismatch":
    case "empty_response":
      return "AI returned an unreadable answer — running deterministic offline checks.";
    case "auth_error":
    case "model_not_found":
    case "invalid_config":
      return "AI service rejected the request — running deterministic offline checks.";
    case "rate_limited":
      return "AI is busy (rate limited) — running deterministic offline checks.";
    case "network_error":
    default:
      return "AI service was unreachable — running deterministic offline checks.";
  }
}

export function BriefReviewWorkspace() {
  const [requestText, setRequestText] = useState("");
  const [analyzedText, setAnalyzedText] = useState("");
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [activeTab, setActiveTab] = useState<OutputTabId>("brief");
  const [briefText, setBriefText] = useState("");
  const [checklistItems, setChecklistItems] = useState<ChecklistItemState[]>([]);
  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAiEnriching, setIsAiEnriching] = useState(false);
  const [isSlowLoading, setIsSlowLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [pulsingFindingId, setPulsingFindingId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const analysisIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const briefDirtyRef = useRef(false);
  const checklistDirtyRef = useRef(false);
  const questionsDirtyRef = useRef(false);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) {
        clearTimeout(pulseTimerRef.current);
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isLoading && !isAiEnriching) {
      return;
    }

    const timer = setTimeout(() => {
      setIsSlowLoading(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, [isLoading, isAiEnriching]);

  function clearReviewResults() {
    setResult(null);
    setAnalyzedText("");
    setBriefText("");
    setChecklistItems([]);
    setQuestions([]);
    setActiveFindingId(null);
    setPulsingFindingId(null);
    setIsAiEnriching(false);
    briefDirtyRef.current = false;
    checklistDirtyRef.current = false;
    questionsDirtyRef.current = false;
  }

  function triggerPulse(findingId: string, targetElementId: string) {
    setActiveFindingId(findingId);
    setPulsingFindingId(findingId);

    if (pulseTimerRef.current) {
      clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = setTimeout(() => {
      setPulsingFindingId((current) => (current === findingId ? null : current));
    }, 1400);

    const target = document.getElementById(targetElementId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function handleSelectHighlight(findingId: string) {
    triggerPulse(findingId, `finding-${findingId}`);
  }

  function handleSelectCard(findingId: string) {
    triggerPulse(findingId, `highlight-${findingId}`);
  }

  function handleSelectExample(text: string) {
    setRequestText(text);
    setError(null);
    textareaRef.current?.focus();
  }

  function handleClear() {
    analysisIdRef.current += 1;
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setIsSlowLoading(false);
    setRequestText("");
    setError(null);
    clearReviewResults();
    textareaRef.current?.focus();
  }

  function handleChangeBrief(value: string) {
    briefDirtyRef.current = true;
    setBriefText(value);
  }

  function handleToggleChecklistItem(id: string) {
    checklistDirtyRef.current = true;
    setChecklistItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)),
    );
  }

  function handleChangeChecklistItemText(id: string, text: string) {
    checklistDirtyRef.current = true;
    setChecklistItems((prev) => prev.map((item) => (item.id === id ? { ...item, text } : item)));
  }

  function handleChangeQuestion(id: string, question: string) {
    questionsDirtyRef.current = true;
    setQuestions((prev) => prev.map((item) => (item.id === id ? { ...item, question } : item)));
  }

  function handleMoveQuestion(index: number, direction: "up" | "down") {
    questionsDirtyRef.current = true;
    setQuestions((prev) => {
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function handleDeleteQuestion(id: string) {
    questionsDirtyRef.current = true;
    setQuestions((prev) => prev.filter((item) => item.id !== id));
  }

  async function callAnalyzeStage(
    text: string,
    stage: "rules" | "ai",
    signal: AbortSignal,
  ): Promise<AnalyzeResult> {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestText: text, stage }),
      signal,
    });

    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      throw new Error(payload.error ?? "Unable to analyze this request. Please try again.");
    }

    const parsed = AnalyzeResultSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error("Received an unexpected response format from the server.");
    }

    return parsed.data;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentId = ++analysisIdRef.current;
    abortControllerRef.current?.abort();
    clearReviewResults();

    if (requestText.trim().length === 0) {
      setError("Please paste a client project request before analyzing.");
      textareaRef.current?.focus();
      return;
    }

    if (requestText.length > MAX_REQUEST_CHARS) {
      setError(
        `Project request must be ${MAX_REQUEST_CHARS.toLocaleString()} characters or fewer.`,
      );
      textareaRef.current?.focus();
      return;
    }

    const submittedText = requestText;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setIsAiEnriching(true);
    setIsSlowLoading(false);
    setError(null);

    const rulesPromise = callAnalyzeStage(submittedText, "rules", controller.signal);
    const aiPromise = callAnalyzeStage(submittedText, "ai", controller.signal);

    let rulesSucceeded = false;

    try {
      const rulesResult = await rulesPromise;
      if (analysisIdRef.current !== currentId) return;

      rulesSucceeded = true;
      setAnalyzedText(submittedText);
      setResult((prev) => (prev?.mode === "ai" ? prev : rulesResult));
      if (!briefDirtyRef.current) setBriefText(buildBrief(rulesResult.findings));
      if (!checklistDirtyRef.current) setChecklistItems(buildChecklist(rulesResult.findings));
      if (!questionsDirtyRef.current) setQuestions(buildQuestions(rulesResult.findings));
      setIsLoading(false);
    } catch (err) {
      if (analysisIdRef.current !== currentId || controller.signal.aborted) return;
      setIsLoading(false);
      setIsAiEnriching(false);
      setIsSlowLoading(false);
      setError(
        err instanceof Error
          ? err.message
          : "Network error while analyzing your request. Please check your connection.",
      );
      return;
    }

    try {
      const aiResult = await aiPromise;
      if (analysisIdRef.current !== currentId) return;

      setAnalyzedText(submittedText);
      setResult(aiResult);

      if (aiResult.mode === "ai") {
        if (!briefDirtyRef.current) setBriefText(buildBrief(aiResult.findings));
        if (!checklistDirtyRef.current) setChecklistItems(buildChecklist(aiResult.findings));
        if (!questionsDirtyRef.current) setQuestions(buildQuestions(aiResult.findings));
      }
    } catch {
      if (analysisIdRef.current !== currentId || controller.signal.aborted) return;
      if (rulesSucceeded) {
        setResult((prev) => (prev ? { ...prev, fallbackReason: "network_error" } : prev));
      }
    } finally {
      if (analysisIdRef.current === currentId) {
        setIsLoading(false);
        setIsAiEnriching(false);
        setIsSlowLoading(false);
      }
    }
  }

  const confirmedCount = result
    ? result.findings.filter((item) => item.label === "confirmed").length
    : 0;
  const totalCount = result ? result.findings.length : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">BriefReady</h1>
            <p className="mt-0.5 text-sm text-slate-700">
              Turn messy client messages into verified facts, checklists, and clear questions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {result && (
              <>
                <span
                  aria-label={`Analysis mode: ${
                    result.mode === "ai" ? `AI-assisted (${result.provider})` : "Rules only"
                  }`}
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                    result.mode === "ai"
                      ? "border-blue-300 bg-blue-100 text-blue-950"
                      : "border-slate-300 bg-slate-200 text-slate-900"
                  }`}
                >
                  {result.mode === "ai" ? `AI-assisted (${result.provider})` : "Rules only"}
                </span>
                <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800">
                  Estimate: {confirmedCount} of {totalCount} findings confirmed
                </span>
              </>
            )}
            <span className="text-xs font-medium text-slate-600">Your text is not stored.</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <PasteRequestForm
          requestText={requestText}
          isLoading={isLoading}
          textareaRef={textareaRef}
          onChangeText={(value) => {
            setRequestText(value);
            if (error) setError(null);
          }}
          onSelectExample={handleSelectExample}
          onClear={handleClear}
          onSubmit={handleSubmit}
        />

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-950"
          >
            {error}
          </div>
        )}

        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm font-medium text-slate-700 shadow-sm"
          >
            {isSlowLoading
              ? "Analyzing... AI is still working"
              : "Checking quotes, dates, deliverables, and missing details..."}
          </div>
        )}

        {!isLoading && result && (
          <div className="space-y-4">
            {isAiEnriching ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-950"
              >
                {isSlowLoading
                  ? "AI is adding more findings... AI is still working"
                  : "AI is adding more findings..."}
              </div>
            ) : (
              result.mode === "rules-only" && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs text-slate-800"
                >
                  <strong className="font-semibold">Rules only:</strong>{" "}
                  {formatFallbackMessage(result.fallbackReason)}
                </div>
              )
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
              <HighlightedRequest
                text={analyzedText}
                findings={result.findings}
                activeFindingId={activeFindingId}
                pulsingFindingId={pulsingFindingId}
                onSelectFinding={handleSelectHighlight}
              />
              <FindingsPanel
                findings={result.findings}
                activeFindingId={activeFindingId}
                pulsingFindingId={pulsingFindingId}
                onSelectFinding={handleSelectCard}
              />
            </div>

            <ReviewTabs
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              briefText={briefText}
              onChangeBrief={handleChangeBrief}
              checklistItems={checklistItems}
              onToggleChecklistItem={handleToggleChecklistItem}
              onChangeChecklistItemText={handleChangeChecklistItemText}
              questions={questions}
              onChangeQuestion={handleChangeQuestion}
              onMoveQuestion={handleMoveQuestion}
              onDeleteQuestion={handleDeleteQuestion}
            />
          </div>
        )}

        {!isLoading && !result && !error && (
          <section
            aria-label="Getting started"
            className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center sm:px-6"
          >
            <p className="text-sm font-medium text-slate-800">No request analyzed yet.</p>
            <p className="mt-1 text-xs text-slate-600">
              Paste a client email or chat message above—or choose an example from the dropdown—and
              click <span className="font-semibold text-slate-800">Analyze</span>.
            </p>
          </section>
        )}

        <section
          aria-labelledby="how-it-works-heading"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h2 id="how-it-works-heading" className="text-sm font-semibold text-slate-900">
                How it works
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                BriefReady runs deterministic rules to detect dates, deliverables, responsibilities,
                vague words, and missing project-type checklist decisions. When an AI provider is
                configured, AI findings are verified word-for-word against your original text; any
                unverified quote is downgraded so assumptions never appear as confirmed facts.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Limitations &amp; privacy</h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                <li>Tuned for English client requests; other languages have limited coverage.</li>
                <li>Both rules and AI can miss nuances—please review all output before sending.</li>
                <li>
                  Your text is not stored on any server or database. In AI mode, the text is sent to
                  the configured third-party AI service for extraction.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
