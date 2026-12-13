"use client";

import type { FormEvent, RefObject } from "react";
import { EXAMPLE_REQUESTS } from "@/data/example-request";
import { MAX_REQUEST_CHARS } from "@/lib/schemas";

interface PasteRequestFormProps {
  requestText: string;
  isLoading: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChangeText: (value: string) => void;
  onSelectExample: (text: string) => void;
  onClear: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function PasteRequestForm({
  requestText,
  isLoading,
  textareaRef,
  onChangeText,
  onSelectExample,
  onClear,
  onSubmit,
}: PasteRequestFormProps) {
  const charCount = requestText.length;
  const isOverLimit = charCount > MAX_REQUEST_CHARS;

  return (
    <section
      aria-labelledby="paste-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label
            id="paste-heading"
            htmlFor="project-request"
            className="text-sm font-semibold text-slate-900"
          >
            Client project request
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="example-select" className="sr-only">
              Try an example
            </label>
            <select
              id="example-select"
              value=""
              disabled={isLoading}
              aria-label="Try an example"
              onChange={(e) => {
                const chosen = EXAMPLE_REQUESTS.find((item) => item.id === e.target.value);
                if (chosen) {
                  onSelectExample(chosen.text);
                }
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="" disabled>
                Try an example...
              </option>
              {EXAMPLE_REQUESTS.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.label}
                </option>
              ))}
            </select>

            {requestText.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                disabled={isLoading}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <textarea
          ref={textareaRef}
          id="project-request"
          name="requestText"
          rows={6}
          value={requestText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="Paste one client message or email here (e.g. features, timeline, deliverables)..."
          aria-describedby="request-help char-counter"
          aria-invalid={isOverLimit}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
            <span
              id="char-counter"
              aria-live="polite"
              className={isOverLimit ? "font-semibold text-rose-700" : "text-slate-600"}
            >
              {charCount.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()} characters
            </span>
            <span id="request-help" className="text-slate-600">
              Text is not stored. In AI mode, text is sent to a third-party AI service.
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            aria-busy={isLoading}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-500 sm:w-auto"
          >
            {isLoading ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                />
                Analyzing...
              </>
            ) : (
              "Analyze"
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
