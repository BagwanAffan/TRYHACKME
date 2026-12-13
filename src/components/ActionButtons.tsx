"use client";

import { useEffect, useRef, useState } from "react";

interface CopyButtonProps {
  label: string;
  getText: () => string;
  variant?: "primary" | "secondary";
}

function copyViaHiddenTextarea(text: string): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  textarea.style.opacity = "0";

  document.body.appendChild(textarea);
  try {
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

export function CopyButton({ label, getText, variant = "secondary" }: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  function scheduleReset(delayMs: number) {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setStatus("idle"), delayMs);
  }

  async function handleCopy() {
    const text = getText();
    let succeeded = false;

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        succeeded = true;
      } catch {
        succeeded = false;
      }
    }

    if (!succeeded) {
      succeeded = copyViaHiddenTextarea(text);
    }

    if (succeeded) {
      setStatus("copied");
      scheduleReset(1800);
    } else {
      setStatus("error");
      scheduleReset(4000);
    }
  }

  const variantClasses =
    variant === "primary"
      ? "bg-slate-900 text-white hover:bg-slate-800 border-slate-900"
      : "bg-white text-slate-800 hover:bg-slate-100 border-slate-300";

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 ${variantClasses}`}
      >
        <span aria-live="polite">{status === "copied" ? "Copied" : label}</span>
      </button>
      {status === "error" && (
        <span role="status" aria-live="polite" className="text-xs font-medium text-rose-800">
          Copy failed, select the text and copy manually
        </span>
      )}
    </div>
  );
}

interface DownloadMarkdownButtonProps {
  filename: string;
  getText: () => string;
}

export function DownloadMarkdownButton({ filename, getText }: DownloadMarkdownButtonProps) {
  function handleDownload() {
    const blob = new Blob([getText()], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
    >
      Download as .md
    </button>
  );
}
