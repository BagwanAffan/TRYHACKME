import { z } from "zod";

export const FindingLabelSchema = z.enum(["confirmed", "unclear", "missing"]);
export type FindingLabel = z.infer<typeof FindingLabelSchema>;

export const FindingCategorySchema = z.enum([
  "deliverable",
  "feature",
  "constraint",
  "date",
  "responsibility",
  "style",
  "decision",
]);
export type FindingCategory = z.infer<typeof FindingCategorySchema>;

export const FindingSourceSchema = z.enum(["rule", "ai"]);
export type FindingSource = z.infer<typeof FindingSourceSchema>;

export const FindingPrioritySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type FindingPriority = z.infer<typeof FindingPrioritySchema>;

export const UNVERIFIED_QUOTE_REASON = "Could not be verified in the original text";

export const FindingSchema = z
  .object({
    id: z.string().min(1),
    label: FindingLabelSchema,
    category: FindingCategorySchema,
    title: z.string().min(1),
    quote: z.string().min(1).nullable(),
    start: z.number().int().nonnegative().nullable(),
    end: z.number().int().nonnegative().nullable(),
    reason: z.string(),
    source: FindingSourceSchema,
    priority: FindingPrioritySchema,
  })
  .superRefine((finding, ctx) => {
    if (finding.label === "missing") {
      if (finding.quote !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["quote"],
          message: 'quote must be null when label is "missing"',
        });
      }
      if (finding.start !== null || finding.end !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["start"],
          message: 'start and end must be null when label is "missing"',
        });
      }
      return;
    }

    if (
      finding.label === "unclear" &&
      finding.quote === null &&
      finding.start === null &&
      finding.end === null &&
      finding.reason === UNVERIFIED_QUOTE_REASON
    ) {
      return;
    }

    if (finding.quote === null) {
      ctx.addIssue({
        code: "custom",
        path: ["quote"],
        message: 'quote is required when label is "confirmed" or "unclear"',
      });
    }

    if (finding.start === null || finding.end === null) {
      ctx.addIssue({
        code: "custom",
        path: ["start"],
        message: 'start and end offsets are required when label is "confirmed" or "unclear"',
      });
      return;
    }

    if (finding.end <= finding.start) {
      ctx.addIssue({
        code: "custom",
        path: ["end"],
        message: "end offset must be greater than start offset",
      });
    }
  });

export type Finding = z.infer<typeof FindingSchema>;

export const AnalyzeModeSchema = z.enum(["ai", "rules-only"]);
export type AnalyzeMode = z.infer<typeof AnalyzeModeSchema>;

export const AnalyzeProviderSchema = z.enum(["primary", "fallback", "none"]);
export type AnalyzeProvider = z.infer<typeof AnalyzeProviderSchema>;

export const FallbackReasonSchema = z.enum([
  "missing_config",
  "missing_key",
  "invalid_config",
  "auth_error",
  "model_not_found",
  "rate_limited",
  "empty_response",
  "timeout",
  "bad_json",
  "schema_mismatch",
  "network_error",
]);
export type FallbackReason = z.infer<typeof FallbackReasonSchema>;

export const AnalyzeResultSchema = z.object({
  findings: z.array(FindingSchema),
  mode: AnalyzeModeSchema,
  provider: AnalyzeProviderSchema,
  fallbackReason: FallbackReasonSchema.optional(),
});

export type AnalyzeResult = z.infer<typeof AnalyzeResultSchema>;

export const MAX_REQUEST_CHARS = 5000;

export const AnalyzeStageSchema = z.enum(["rules", "ai", "full"]);
export type AnalyzeStage = z.infer<typeof AnalyzeStageSchema>;

export const AnalyzeRequestSchema = z.object({
  requestText: z
    .string()
    .refine((value) => value.trim().length > 0, "Please paste a project request.")
    .refine(
      (value) => value.length <= MAX_REQUEST_CHARS,
      `Project request must be ${MAX_REQUEST_CHARS} characters or fewer.`,
    ),
  stage: AnalyzeStageSchema.optional(),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
