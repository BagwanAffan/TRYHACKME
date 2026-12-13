import { FindingSchema, type Finding } from "@/lib/schemas";
import { findVagueTermMatches, type RawMatch } from "@/lib/rules/vague-terms";
import {
  findDateMatches,
  findDeliverableNounMatches,
  findFeatureMatches,
  findQuantifiedDeliverableMatches,
  findResponsibilityMatches,
} from "@/lib/rules/patterns";
import { detectProjectType, findMissing } from "@/lib/rules/missing";

function spansOverlap(a: RawMatch, b: RawMatch): boolean {
  return a.start < b.end && b.start < a.end;
}

function resolveOverlaps(candidates: RawMatch[]): RawMatch[] {
  // Prefer longer spans first; earlier start breaks ties.
  const ordered = [...candidates].sort((a, b) => {
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  const accepted: RawMatch[] = [];
  for (const candidate of ordered) {
    if (accepted.some((existing) => spansOverlap(existing, candidate))) {
      continue;
    }
    accepted.push(candidate);
  }

  return accepted.sort((a, b) => a.start - b.start);
}

function deduplicateMatches(matches: RawMatch[]): RawMatch[] {
  const seen = new Set<string>();
  const unique: RawMatch[] = [];

  for (const match of matches) {
    if (seen.has(match.key)) continue;
    seen.add(match.key);
    unique.push(match);
  }

  return unique;
}

export function extractRuleFindings(text: string): Finding[] {
  if (text.trim().length === 0) {
    return [];
  }

  // Order matters only when two candidates share identical length and start offset.
  const rawCandidates: RawMatch[] = [
    ...findQuantifiedDeliverableMatches(text),
    ...findDateMatches(text),
    ...findResponsibilityMatches(text),
    ...findVagueTermMatches(text),
    ...findDeliverableNounMatches(text),
    ...findFeatureMatches(text),
  ];

  const nonOverlapping = resolveOverlaps(rawCandidates);
  const uniqueMatches = deduplicateMatches(nonOverlapping);

  const presentFindings: Finding[] = uniqueMatches.map((match, idx) =>
    FindingSchema.parse({
      id: `rule-${idx + 1}`,
      label: match.label,
      category: match.category,
      title: match.title,
      quote: match.quote,
      start: match.start,
      end: match.end,
      reason: match.reason,
      source: "rule",
      priority: match.priority,
    }),
  );

  const projectType = detectProjectType(text);
  const missingFindings = findMissing(text, presentFindings, projectType);

  return [...presentFindings, ...missingFindings];
}
