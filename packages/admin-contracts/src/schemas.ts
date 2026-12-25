import { z } from "zod";

/**
 * Shared admin ↔ admin-api contracts (Fable T27, finding D4).
 *
 * These zod schemas are the SINGLE source of truth for the admin panel forms
 * (`apps/admin`) and the admin-api route handlers (`apps/admin-api`). Numeric
 * fields use `z.coerce.number()` so the same schema validates both HTML form
 * strings (frontend) and JSON numbers (backend) without drift.
 */

// ── Auth ────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

// ── Users ───────────────────────────────────────────────────────────────────

export const subscriptionPlanSchema = z.string().min(1, "Choose a plan").max(50, "Plan name is too long");
export const audienceGroupSchema = z.enum(["admin", "tester", "product"]);

// ── Rate-limit plans ──────────────────────────────────────────────────────────

/**
 * Premium feature keys a plan can unlock (the `plan_feature_access` junction).
 * Mirrors `FEATURE_KEYS` in @polyglot/core — this package ships to the browser
 * bundle and cannot depend on core, so the list is duplicated here and a drift
 * test in apps/admin-api keeps the two in lockstep.
 */
export const featureKeySchema = z.enum([
  "grammarBreakdown",
  "etymology",
  "grammarDetail",
  "clarification",
  "pronunciation",
  "voiceInput",
  "photoTranslate",
  "mentor",
]);

/** What a promo code or an admin can open for one person; mirrors `GRANTABLE_FEATURES` in core (same drift test). */
export const grantableFeatureSchema = z.enum([
  "extension",
  "etymology",
  "clarification",
  "pronunciation",
  "voiceInput",
  "photoTranslate",
  "mentor",
]);

/** `group`: a plan's name or a role; `limits`: its number on a plan, null = no limit. */
export const featureChangeSchema = z.object({
  group: z.string().min(1).max(50).optional(),
  limits: z.record(z.string().min(1).max(50), z.number().int().min(0).max(100_000).nullable()).optional(),
  on: z.boolean().optional(),
});

export type AudienceGroup = z.infer<typeof audienceGroupSchema>;

export const PROMO_DEFAULT_DAYS = 60;

/** Mirrors `EXTENSION_GRANT_DAILY` in core (same drift test): what the panel offers first. */
export const EXTENSION_DEFAULT_DAILY = 150;

/** How much of a feature is given. Only the extension has a number of its own so far. */
const grantLimits = z
  .object({
    extension: z.object({
      count: z
        .number("Set a daily limit for the extension")
        .int("The limit must be a whole number")
        .min(1, "At least 1 a day")
        .max(2000, "At most 2000 a day"),
      window: z.literal("day"),
    }),
  })
  .partial()
  .default({});

/** The extension is given with a number: free, but never without an end to it. */
const extensionHasLimit = ({ features, limits }: { features: string[]; limits: z.output<typeof grantLimits> }) =>
  !features.includes("extension") || limits.extension !== undefined;
const NO_EXTENSION_LIMIT = { path: ["limits"], message: "Set a daily limit for the extension" };

/** The plans that can be given for some days; mirrors `GIFT_PLANS` in core (same drift test). */
export const giftPlanSchema = z.enum(["plus", "pro"]);
export type GiftPlan = z.infer<typeof giftPlanSchema>;

const grantedFeatures = z.array(grantableFeatureSchema);
type GrantTerms = { plan: GiftPlan | null; features: string[]; days: number | null };
/** Either a whole plan for some days, or at least one feature. */
const givesSomething = ({ plan, features }: GrantTerms) =>
  plan === null ? features.length > 0 : features.length === 0;
const NOTHING_GIVEN = { path: ["features"], message: "Choose a plan or at least one feature" };
/** A given plan always ends: one without an end is set with the Plan button. */
const planHasDays = ({ plan, days }: GrantTerms) => plan === null || days !== null;
const NO_PLAN_DAYS = { path: ["days"], message: "Set the days for the plan" };

/** Null = forever. */
const accessDays = z.number().int("Days must be a whole number").min(1, "At least one day").max(3650).nullable();

export const promoCodeCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{4,30}$/, "4 to 30 letters A–Z, digits or dashes"),
    plan: giftPlanSchema.nullable().default(null),
    features: grantedFeatures,
    limits: grantLimits,
    days: accessDays,
    maxActivations: z.number().int().min(1, "At least one activation").max(1_000_000).nullable(),
    /** The last day it can be activated, whole (UTC). */
    validUntil: z.iso.date("Enter a date").nullable(),
  })
  .refine(givesSomething, NOTHING_GIVEN)
  .refine(planHasDays, NO_PLAN_DAYS)
  .refine(extensionHasLimit, NO_EXTENSION_LIMIT);

export const promoCodeActiveSchema = z.object({ isActive: z.boolean() });

export const featureGrantSchema = z
  .object({
    plan: giftPlanSchema.nullable().default(null),
    features: grantedFeatures,
    limits: grantLimits,
    days: accessDays,
  })
  .refine(givesSomething, NOTHING_GIVEN)
  .refine(planHasDays, NO_PLAN_DAYS)
  .refine(extensionHasLimit, NO_EXTENSION_LIMIT);

export const prolongGrantSchema = z.object({ days: z.number().int("Days must be a whole number").min(1).max(3650) });

export type PromoCodeInput = z.infer<typeof promoCodeCreateSchema>;
export type FeatureGrantInput = z.infer<typeof featureGrantSchema>;

export const rateLimitPlanSchema = z.object({
  name: z.string().min(1, "Name is required").max(50, "Name is too long"),
  label: z.string().min(1, "Label is required").max(100, "Label is too long"),
  translationLimit: z.coerce.number().int("Limit must be an integer").min(0, "Limit cannot be negative").nullable(),
  videoLimit: z.coerce
    .number()
    .int("Video limit must be an integer")
    .min(0, "Video limit cannot be negative")
    .nullable()
    .default(null),
  videoWindow: z.enum(["none", "lifetime", "monthly"]).default("none"),
  /** Max mentor turns per UTC day. `null` = unlimited (Pro's pitch). */
  mentorDailyLimit: z.coerce
    .number()
    .int("Mentor daily limit must be an integer")
    .min(0, "Mentor daily limit cannot be negative")
    .nullable()
    .default(null),
  /**
   * Max grammar checks per UTC day. `null` = unlimited, `0` = not in the plan.
   * Required, unlike its neighbours: an absent field must not default to `null`,
   * because here that silently uncaps a plan — and negatives are refused because
   * `-1` is the column's "never configured" sentinel the deploy backfill replaces.
   */
  grammarCheckDailyLimit: z.coerce
    .number()
    .int("Grammar check daily limit must be an integer")
    .min(0, "Grammar check daily limit cannot be negative")
    .nullable(),
  /**
   * Daily credit ceiling — the operational guard every account obeys, internal
   * roles included. Empty means the built-in default, never "no ceiling", so the
   * form cannot express an uncapped plan. `0` is rejected for the same reason a
   * `0` price is: a typo would take the bot down for everyone on the plan.
   */
  dailyCreditCeiling: z.coerce
    .number()
    .int("Daily ceiling must be an integer")
    .min(1, "Daily ceiling must be at least 1 — leave empty to use the default")
    .nullable()
    .default(null),
  /**
   * Display price in euro cents (500 = €5/mo). `null` = not for sale, which is the
   * only way to withdraw a plan from the upgrade screen — so `0` is rejected
   * rather than treated as "free but purchasable", where a typo would publish a
   * plan anyone can activate for nothing.
   */
  priceUsdCents: z.coerce
    .number()
    .int("Price must be an integer number of cents")
    .min(1, "Price must be at least 1 cent — leave empty for a plan that is not for sale")
    .nullable()
    .default(null),
  creditCost: z.coerce
    .number()
    .int("Credit cost must be an integer")
    .min(1, "Credit cost must be at least 1")
    .default(1),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  /** Model this plan's users are served by. null = use the globally default model. */
  aiModelId: z.string().min(1).max(255).nullable().default(null),
  /**
   * Feature keys the plan unlocks. Optional on purpose: a body without the field
   * leaves the junction untouched, so a caller editing only plan columns (e.g.
   * the AI Models page routing a plan to a model) can never silently wipe access.
   */
  features: z.array(featureKeySchema).optional(),
});

// ── Translation presets ───────────────────────────────────────────────────────

export const presetConfigSchema = z.object({
  synonyms: z.boolean(),
  examples: z.boolean(),
  alternatives: z.boolean(),
  equivalentNote: z.boolean(),
  connotationWarning: z.boolean(),
});

export const presetCreateSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Name is too long"),
  label: z.string().min(1, "Label is required").max(255, "Label is too long"),
  config: presetConfigSchema,
  isActive: z.boolean().default(true),
});

export const presetUpdateSchema = z.object({
  label: z.string().min(1, "Label is required").max(255, "Label is too long").optional(),
  config: presetConfigSchema.optional(),
  isActive: z.boolean().optional(),
});

// ── Word-picker presets ───────────────────────────────────────────────────────

/**
 * A curated angle on a language, offered to the user as the first step in the
 * bot's main menu. `prompt` is the instruction handed to the model, so it is the
 * field that decides what the angle actually produces — hence the length floor.
 */
export const wordPickerPresetCreateSchema = z.object({
  slug: z
    .string()
    .min(1, "Slug is required")
    .max(64, "Slug is too long")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, digits and hyphens"),
  emoji: z.string().min(1, "Emoji is required").max(16, "Emoji is too long"),
  title: z.string().min(1, "Title is required").max(120, "Title is too long"),
  /** Interface-language code → title; missing codes fall back to `title`. */
  titleI18n: z.record(z.string(), z.string().max(120, "Translated title is too long")).default({}),
  prompt: z.string().min(20, "Describe the angle in at least 20 characters").max(4000, "Prompt is too long"),
  /** Learning languages this angle is offered for; empty means every language. */
  learningLangs: z.array(z.string().min(2).max(16)).default([]),
  sortOrder: z.coerce.number().int("Order must be an integer").min(0, "Order cannot be negative").default(0),
  isActive: z.boolean().default(true),
});

export const wordPickerPresetUpdateSchema = wordPickerPresetCreateSchema.omit({ slug: true }).partial();

// ── AI models ─────────────────────────────────────────────────────────────────

export const aiModelCreateSchema = z.object({
  id: z.string().min(1, "Model ID is required").max(255, "Model ID is too long"),
  name: z.string().min(1, "Display name is required").max(255, "Display name is too long"),
  provider: z.string().min(1, "Provider is required").max(100, "Provider is too long"),
  maxTokens: z.coerce.number().int("Max tokens must be an integer").min(1, "Max tokens must be at least 1"),
  costPer1kInput: z.coerce.number().min(0, "Input cost cannot be negative"),
  costPer1kOutput: z.coerce.number().min(0, "Output cost cannot be negative"),
  isEnabled: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  isFallback: z.boolean().default(false),
});

export const aiModelUpdateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  provider: z.string().min(1).max(100).optional(),
  maxTokens: z.coerce.number().int().min(1).optional(),
  costPer1kInput: z.coerce.number().min(0).optional(),
  costPer1kOutput: z.coerce.number().min(0).optional(),
  isEnabled: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  isFallback: z.boolean().optional(),
});

export const aiModelSelectSchema = z.object({
  id: z.string().min(1, "Choose a model"),
});

/** Body of the "which model is the failover" write. `null` = no failover model. */
export const aiModelFallbackSchema = z.object({
  modelId: z.string().min(1).max(255).nullable(),
});

// ── Settings: AI generation defaults ──────────────────────────────────────────

export const aiDefaultsSchema = z.object({
  maxTokens: z.coerce.number().int("Max tokens must be an integer").min(1, "Max tokens must be at least 1"),
  temperature: z.coerce.number().min(0, "Temperature cannot be negative").max(2, "Temperature cannot exceed 2"),
  frequencyPenalty: z.coerce
    .number()
    .min(0, "Frequency penalty cannot be negative")
    .max(2, "Frequency penalty cannot exceed 2"),
  maxRetries: z.coerce.number().int("Max retries must be an integer").min(0).max(10),
  // Capped at the bot's loader guard (`LONG_OP_TIMEOUT_MS`), which clamps the
  // budget strictly below itself so the adapter aborts first. Must match the
  // read-side max in `@polyglot/core`'s `ai-defaults.schema.ts`.
  requestTimeoutMs: z.coerce
    .number()
    .int("Request timeout must be an integer")
    .min(1_000, "Request timeout must be at least 1000 ms")
    .max(90_000, "Request timeout cannot exceed 90000 ms"),
});

// ── Settings: notifications ────────────────────────────────────────────────────

export const notificationSettingsSchema = z.object({
  defaultTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
  defaultType: z.enum(["suggested", "srs", "contextual", "expressions"]),
  inactivityDays: z.coerce.number().int("Inactivity days must be an integer").min(1),
  notificationTimesLimit: z.coerce
    .number()
    .int("Notification times limit must be an integer")
    .min(1)
    .max(48)
    .default(12),
});

// ── Settings: SRS ──────────────────────────────────────────────────────────────

export const srsSettingsSchema = z.object({
  minEaseFactor: z.coerce.number().min(1, "Minimum ease factor must be at least 1").max(3),
  defaultEaseFactor: z.coerce.number().min(1, "Default ease factor must be at least 1").max(5),
});

// ── Settings: dictionary ───────────────────────────────────────────────────────

export const dictionarySettingsSchema = z.object({
  flashcardLimit: z.coerce.number().int("Flashcard limit must be an integer").min(1),
});

// ── Settings: video vocabulary ─────────────────────────────────────────────────

/**
 * TTS settings. `voice` may be empty because some speech models expose no voice
 * concept at all, but `modelId` may not: an enabled config with a blank model
 * renders no pronunciation button, which reads as a broken feature rather than a
 * disabled one. Turning it off is what `enabled: false` is for.
 */
export const ttsSettingsSchema = z.object({
  enabled: z.coerce.boolean(),
  modelId: z.string().min(1, "TTS model is required"),
  voice: z.string(),
  maxChars: z.coerce.number().int("Max characters must be an integer").min(1).max(5000),
});

/**
 * STT (voice-message transcription) settings. Same enabled/modelId coupling as
 * TTS above: an enabled config with a blank model would try to transcribe with
 * nothing to call, which reads as a broken feature rather than a disabled one.
 */
export const sttSettingsSchema = z
  .object({
    enabled: z.coerce.boolean(),
    modelId: z.string(),
    maxDurationSec: z.coerce.number().int("Max duration must be an integer").min(1).max(600),
  })
  .refine((c) => !c.enabled || c.modelId.trim().length > 0, {
    message: "STT model is required when enabled",
    path: ["modelId"],
  });

/**
 * Mentor-chat settings. Unlike TTS/STT there is no enabled/model coupling: an
 * empty `modelId` does not disable the feature (mentor has its own entitlement
 * gate) — it means "answer with the regular default-model chain".
 */
export const mentorSettingsSchema = z.object({
  modelId: z.string().max(255, "Model ID is too long"),
  maxTokens: z.coerce
    .number()
    .int("Max tokens must be an integer")
    .min(100, "Max tokens must be at least 100")
    .max(4000, "Max tokens cannot exceed 4000"),
});

/**
 * Motivation kill switch — four independent booleans, no coercion. `z.coerce.boolean()`
 * is wrong here: it turns the string "false" a form might submit into `true`, which
 * for a switch whose whole job is turning a surface OFF is the one failure that
 * matters. Every key is required so a partial PUT can never leave a stale switch.
 */
const progressThreshold = z.number().int().min(1);

export const motivationSettingsSchema = z.object({
  recordingEnabled: z.boolean(),
  enabled: z.boolean(),
  praiseEnabled: z.boolean(),
  recoveryEnabled: z.boolean(),
  progressGoalsEnabled: z.boolean(),
  progressMinActiveDays: progressThreshold.max(31),
  progressMinNewWords: progressThreshold,
  progressDayTaskReviews: progressThreshold,
  progressRhythmDays: progressThreshold.max(7),
  progressMonthsForReward: progressThreshold,
  progressRewardDays: progressThreshold.max(366),
});

export const videoVocabularySettingsSchema = z
  .object({
    monthlyLimit: z.coerce.number().int("Monthly limit must be an integer").min(1),
    minPhrases: z.coerce.number().int("Minimum phrases must be an integer").min(1),
    maxPhrases: z.coerce.number().int("Maximum phrases must be an integer").min(1),
    extractionModelId: z.string().min(1, "Extraction model is required"),
  })
  .refine((c) => c.maxPhrases >= c.minPhrases, {
    message: "maxPhrases must be greater than or equal to minPhrases",
    path: ["maxPhrases"],
  });

/**
 * One release note as the sender approved it: the id ties the send back to the
 * repository queue (and to what a reader already received), while `texts` carries
 * the wording actually sent — the panel may edit it before pressing send, and an
 * edit never travels back into the repository.
 *
 * The audience is deliberately not a field: release notes go to `admin` and
 * `tester`, and widening that is a decision for the product, not for one form.
 */
export const releaseNoteSendSchema = z.object({
  notes: z
    .array(
      z.object({
        id: z.string().min(1, "Note id is required").max(64),
        texts: z.record(
          z.string().min(2).max(8),
          z.string().min(1, "A note cannot be empty").max(3500, "A note must fit one Telegram message"),
        ),
      }),
    )
    .min(1, "Pick at least one note to send"),
});

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Flatten a ZodError into a single user-facing string for form error display. */
export function zodErrorMessage(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join("; ");
}
