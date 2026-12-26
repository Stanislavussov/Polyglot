import type { GroupedFeatureId, PaidFeatureId } from "@polyglot/core/paid-features";

/** What every plan has, each its own number of (null = no limit): never locked, so no button wears a gem for it. */
export type CountedFeatureId = "translations" | "extension";
/** Videos are the plans' own `video` line: a number of them, with a starter one on Free. */
export type OpenedFeatureId = Exclude<GroupedFeatureId, "videos">;
/** Every line the plans' table can have. */
export type PlanRowId = PaidFeatureId | CountedFeatureId | OpenedFeatureId;
