import type { AudienceGroup } from "@polyglot/admin-contracts";
import type { GrantLimits } from "./api";

/** The roles in the order of what they open, with the words the panel explains them by. */
export const ROLES: readonly { value: AudienceGroup; label: string; about: string }[] = [
  { value: "product", label: "User", about: "Gets what their plan includes, plus anything opened personally." },
  { value: "tester", label: "Tester", about: "Everything free and without plan limits, and unreleased features." },
  {
    value: "admin",
    label: "Admin",
    about: "As a tester, plus the live talk with the tutor and publishing word packs. Does not open this panel.",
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

/** What was given, with its number where it has one. */
export const givenList = ({ features, limits }: { features: readonly string[]; limits: GrantLimits | null }): string =>
  features
    .map((feature) => {
      const limit = limits?.[feature];
      return `${FEATURE_LABELS[feature] ?? feature}${limit ? ` (${limit.count} a ${limit.window})` : ""}`;
    })
    .join(", ");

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

/** An empty number field means "no limit" everywhere on these forms. */
export const numberOrNull = (value: string | number): number | null =>
  String(value).trim() === "" ? null : Number(value);
