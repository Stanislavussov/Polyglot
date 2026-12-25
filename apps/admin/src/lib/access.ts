import type { AudienceGroup, GiftPlan } from "@polyglot/admin-contracts";
import type { GrantLimits } from "./api";

/** The roles in the order of what they open, with the words the panel explains them by. */
export const ROLES: readonly { value: AudienceGroup; label: string; about: string }[] = [
  { value: "product", label: "User", about: "Gets what their plan includes, plus anything opened personally." },
  { value: "tester", label: "Tester", about: "Everything free and without plan limits, and unreleased features." },
  {
    value: "admin",
    label: "Admin",
    about:
      "As a tester, plus the live talk with the tutor and publishing word packs. Has a link to this panel on the website; signing in here is separate.",
  },
];

/** Opens the browser extension's paid parts and nothing outside it. */
export const EXTENSION_FEATURE = "extension";

/** How the panel names the features a person can be given. */
export const FEATURE_LABELS: Record<string, string> = {
  extension: "Browser extension only",
  etymology: "Etymology",
  clarification: "Clarify and other meanings",
  pronunciation: "Word audio",
  voiceInput: "Voice messages",
  photoTranslate: "Photo translation",
  mentor: "Mentor",
};

export const featureList = (features: readonly string[]): string =>
  features.map((feature) => FEATURE_LABELS[feature] ?? feature).join(", ");

/** What a code or a person can be given: single features, or a whole plan for some days. */
export type Gift = GiftPlan | "features";
export const GIFTS: readonly { value: Gift; label: string }[] = [
  { value: "features", label: "Single features" },
  { value: "plus", label: "Whole Plus" },
  { value: "pro", label: "Whole Pro" },
];

interface Given {
  plan: GiftPlan | null;
  features: readonly string[];
  limits: GrantLimits | null;
}

/** What was given, with its number where it has one. */
export const givenList = ({ plan, features, limits }: Given): string => {
  if (plan) return GIFTS.find(({ value }) => value === plan)?.label ?? plan;
  return features
    .map((feature) => {
      const limit = limits?.[feature];
      return `${FEATURE_LABELS[feature] ?? feature}${limit ? ` (${limit.count} a ${limit.window})` : ""}`;
    })
    .join(", ");
};

/** The limits a form sends: the extension's number only when the extension itself is given. */
export const limitsFor = (features: readonly string[], extensionDaily: string | number) =>
  features.includes(EXTENSION_FEATURE)
    ? {
        extension: {
          count: String(extensionDaily).trim() === "" ? Number.NaN : Number(extensionDaily),
          window: "day" as const,
        },
      }
    : {};

/** What the choice on a form gives: a whole plan, or the ticked features. */
export const termsOf = (gift: Gift, ticked: string[], extensionDaily: string | number) => {
  const features = gift === "features" ? ticked : [];
  return { plan: gift === "features" ? null : gift, features, limits: limitsFor(features, extensionDaily) };
};

/** An empty number field means "no limit" everywhere on these forms. */
export const numberOrNull = (value: string | number): number | null =>
  String(value).trim() === "" ? null : Number(value);
