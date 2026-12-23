/** How the panel names the features a person can be given. */
export const FEATURE_LABELS: Record<string, string> = {
  etymology: "Etymology",
  clarification: "Clarify and other meanings",
  pronunciation: "Word audio",
  voiceInput: "Voice messages",
  mentor: "Mentor",
};

export const featureList = (features: readonly string[]): string =>
  features.map((feature) => FEATURE_LABELS[feature] ?? feature).join(", ");

/** An empty number field means "no limit" everywhere on these forms. */
export const numberOrNull = (value: string | number): number | null =>
  String(value).trim() === "" ? null : Number(value);
