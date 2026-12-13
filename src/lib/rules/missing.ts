import { z } from "zod";
import rawWebsitePack from "@/data/checklists/website.json";
import rawMobileAppPack from "@/data/checklists/mobile-app.json";
import rawDesignPack from "@/data/checklists/design.json";
import rawContentPack from "@/data/checklists/content.json";
import rawGeneralPack from "@/data/checklists/general.json";
import {
  FindingCategorySchema,
  FindingPrioritySchema,
  FindingSchema,
  type Finding,
} from "@/lib/schemas";

export type ProjectType = "website" | "mobile-app" | "design" | "content" | "general";

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  category: FindingCategorySchema,
  requiresContext: z.array(z.string()).optional(),
  keywords: z.array(z.string()),
  patterns: z.array(z.string()),
  priority: FindingPrioritySchema,
  reason: z.string().min(1),
  question: z.string().min(1),
});

export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

const ChecklistPackSchema = z.array(ChecklistItemSchema).min(1);

export const CHECKLIST_PACKS: Record<ProjectType, readonly ChecklistItem[]> = {
  website: ChecklistPackSchema.parse(rawWebsitePack),
  "mobile-app": ChecklistPackSchema.parse(rawMobileAppPack),
  design: ChecklistPackSchema.parse(rawDesignPack),
  content: ChecklistPackSchema.parse(rawContentPack),
  general: ChecklistPackSchema.parse(rawGeneralPack),
};

interface TypeSignal {
  phrase: string;
  weight: number;
}

const PROJECT_TYPE_SIGNALS: Record<Exclude<ProjectType, "general">, readonly TypeSignal[]> = {
  website: [
    { phrase: "website", weight: 3 },
    { phrase: "landing page", weight: 3 },
    { phrase: "web app", weight: 3 },
    { phrase: "web application", weight: 3 },
    { phrase: "online store", weight: 3 },
    { phrase: "e-commerce", weight: 3 },
    { phrase: "ecommerce", weight: 3 },
    { phrase: "webpage", weight: 2 },
    { phrase: "homepage", weight: 2 },
    { phrase: "wordpress", weight: 2 },
    { phrase: "shopify", weight: 2 },
    { phrase: "domain", weight: 2 },
    { phrase: "hosting", weight: 2 },
    { phrase: "seo", weight: 2 },
    { phrase: "site", weight: 1 },
    { phrase: "pages", weight: 1 },
  ],
  "mobile-app": [
    { phrase: "mobile app", weight: 4 },
    { phrase: "mobile application", weight: 4 },
    { phrase: "react native", weight: 3 },
    { phrase: "flutter", weight: 3 },
    { phrase: "app store", weight: 3 },
    { phrase: "play store", weight: 3 },
    { phrase: "ios", weight: 2 },
    { phrase: "android", weight: 2 },
    { phrase: "iphone", weight: 2 },
    { phrase: "apk", weight: 2 },
    { phrase: "testflight", weight: 2 },
    { phrase: "screens", weight: 1 },
    { phrase: "app", weight: 1 },
  ],
  design: [
    { phrase: "ui design", weight: 3 },
    { phrase: "ux design", weight: 3 },
    { phrase: "brand identity", weight: 3 },
    { phrase: "graphic design", weight: 3 },
    { phrase: "style guide", weight: 3 },
    { phrase: "logo", weight: 2 },
    { phrase: "poster", weight: 2 },
    { phrase: "flyer", weight: 2 },
    { phrase: "brochure", weight: 2 },
    { phrase: "banner", weight: 2 },
    { phrase: "figma", weight: 2 },
    { phrase: "wireframe", weight: 2 },
    { phrase: "mockup", weight: 2 },
    { phrase: "branding", weight: 2 },
    { phrase: "design", weight: 1 },
  ],
  content: [
    { phrase: "blog post", weight: 3 },
    { phrase: "blog posts", weight: 3 },
    { phrase: "promo video", weight: 3 },
    { phrase: "video editing", weight: 3 },
    { phrase: "copywriting", weight: 3 },
    { phrase: "case study", weight: 3 },
    { phrase: "social media posts", weight: 3 },
    { phrase: "video", weight: 2 },
    { phrase: "article", weight: 2 },
    { phrase: "articles", weight: 2 },
    { phrase: "script", weight: 2 },
    { phrase: "podcast", weight: 2 },
    { phrase: "youtube", weight: 2 },
    { phrase: "newsletter", weight: 2 },
    { phrase: "voiceover", weight: 2 },
    { phrase: "reel", weight: 2 },
  ],
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeyword(text: string, keyword: string): boolean {
  const regex = new RegExp(`(?<![A-Za-z0-9])${escapeRegex(keyword)}(?![A-Za-z0-9])`, "i");
  return regex.test(text);
}

export function detectProjectType(text: string): ProjectType {
  if (text.trim().length === 0) {
    return "general";
  }

  let bestType: ProjectType = "general";
  let bestScore = 0;

  for (const [type, signals] of Object.entries(PROJECT_TYPE_SIGNALS) as Array<
    [Exclude<ProjectType, "general">, readonly TypeSignal[]]
  >) {
    let score = 0;
    for (const signal of signals) {
      if (matchesKeyword(text, signal.phrase)) {
        score += signal.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestType = type;
    }
  }

  // Only assign a specific pack when clear domain signals exist (score >= 2).
  return bestScore >= 2 ? bestType : "general";
}

function isItemCoveredByText(text: string, item: ChecklistItem): boolean {
  if (item.keywords.some((kw) => matchesKeyword(text, kw))) {
    return true;
  }
  return item.patterns.some((pattern) => new RegExp(pattern, "i").test(text));
}

function isItemCoveredByFindings(
  item: ChecklistItem,
  existingFindings: readonly Finding[],
): boolean {
  if (item.category === "date") {
    return existingFindings.some((f) => f.category === "date");
  }

  if (item.id.endsWith("-features")) {
    return existingFindings.some((f) => f.label === "confirmed" && f.category === "feature");
  }

  if (item.id === "website-pages") {
    return existingFindings.some(
      (f) =>
        f.label === "confirmed" &&
        f.category === "deliverable" &&
        /\b(?:pages?|screens?|landing\s+page)\b/i.test(f.quote ?? ""),
    );
  }

  if (item.id === "mobile-screens") {
    return existingFindings.some(
      (f) =>
        f.label === "confirmed" &&
        f.category === "deliverable" &&
        /\b(?:screens?|views?)\b/i.test(f.quote ?? ""),
    );
  }

  if (item.id === "design-deliverables" || item.id === "content-volume-format") {
    return existingFindings.some(
      (f) =>
        f.label === "confirmed" &&
        f.category === "deliverable" &&
        /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(f.quote ?? ""),
    );
  }

  if (item.id === "website-content-owner") {
    return existingFindings.some(
      (f) =>
        f.label === "confirmed" &&
        f.category === "responsibility" &&
        /\b(?:copy|content|text|photos|images)\b/i.test(f.quote ?? ""),
    );
  }

  if (item.id === "general-content-owner") {
    return existingFindings.some(
      (f) =>
        f.label === "confirmed" &&
        f.category === "responsibility" &&
        !/\b(?:hosting|domain|dns|server|vercel|netlify)\b/i.test(f.quote ?? ""),
    );
  }

  if (item.id === "website-hosting-domain") {
    return existingFindings.some(
      (f) =>
        f.label === "confirmed" &&
        f.category === "responsibility" &&
        /\b(?:hosting|domain|dns|server|vercel|netlify)\b/i.test(f.quote ?? ""),
    );
  }

  return false;
}

export function findMissing(
  text: string,
  existingFindings: readonly Finding[],
  type: ProjectType,
): Finding[] {
  if (text.trim().length === 0) {
    return [];
  }

  const pack = CHECKLIST_PACKS[type];
  const missing: Finding[] = [];

  for (const item of pack) {
    if (item.requiresContext && !item.requiresContext.some((kw) => matchesKeyword(text, kw))) {
      continue;
    }
    if (isItemCoveredByFindings(item, existingFindings) || isItemCoveredByText(text, item)) {
      continue;
    }

    missing.push(
      FindingSchema.parse({
        id: `missing-${item.id}`,
        label: "missing",
        category: item.category,
        title: item.label,
        quote: null,
        start: null,
        end: null,
        reason: item.reason,
        source: "rule",
        priority: item.priority,
      }),
    );
  }

  return missing;
}

const CHECKLIST_QUESTIONS = new Map(
  Object.values(CHECKLIST_PACKS)
    .flat()
    .map((item) => [item.id, item.question]),
);

export function findChecklistQuestion(findingId: string): string | null {
  const normalizedId = findingId.startsWith("missing-")
    ? findingId.slice("missing-".length)
    : findingId;
  return CHECKLIST_QUESTIONS.get(normalizedId) ?? null;
}
