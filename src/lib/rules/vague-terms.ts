import { z } from "zod";
import rawVagueTerms from "@/data/vague-terms.json";
import {
  FindingCategorySchema,
  FindingPrioritySchema,
  type FindingCategory,
  type FindingPriority,
} from "@/lib/schemas";

export const VagueTermEntrySchema = z.object({
  term: z.string().min(1),
  category: FindingCategorySchema,
  priority: FindingPrioritySchema,
  why: z.string().min(1),
  question: z.string().min(1),
});

export type VagueTermEntry = z.infer<typeof VagueTermEntrySchema>;

const VagueTermListSchema = z.array(VagueTermEntrySchema);

export const VAGUE_TERMS: readonly VagueTermEntry[] = VagueTermListSchema.parse(rawVagueTerms);

// Sort longest-first so multi-word phrases (e.g. "easy to use") take precedence over sub-terms ("easy").
const SORTED_VAGUE_TERMS = [...VAGUE_TERMS].sort((a, b) => b.term.length - a.term.length);

export interface RawMatch {
  label: "confirmed" | "unclear";
  category: FindingCategory;
  title: string;
  quote: string;
  start: number;
  end: number;
  reason: string;
  priority: FindingPriority;
  key: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildBoundaryRegex(term: string): RegExp {
  const escaped = escapeRegex(term);
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "gi");
}

function toTitleCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function findVagueTermMatches(text: string): RawMatch[] {
  const matches: RawMatch[] = [];

  for (const entry of SORTED_VAGUE_TERMS) {
    const regex = buildBoundaryRegex(entry.term);
    let hit: RegExpExecArray | null;

    while ((hit = regex.exec(text)) !== null) {
      const start = hit.index;
      const quote = hit[0];
      const end = start + quote.length;

      matches.push({
        label: "unclear",
        category: entry.category,
        title: toTitleCase(entry.term),
        quote,
        start,
        end,
        reason: entry.why,
        priority: entry.priority,
        key: `vague:${entry.term.toLowerCase()}`,
      });
    }
  }

  return matches;
}

const VAGUE_TERM_QUESTIONS = new Map(
  VAGUE_TERMS.map((entry) => [entry.term.toLowerCase(), entry.question]),
);

export function findVagueTermQuestion(termOrQuote: string): string | null {
  return VAGUE_TERM_QUESTIONS.get(termOrQuote.trim().toLowerCase()) ?? null;
}
