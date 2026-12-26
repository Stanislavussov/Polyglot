/**
 * Marks a monster drawn into the static page, where nobody's own monster is known yet: BaseLayout hides it for a
 * learner who has one, so the app's monster never flashes before theirs.
 */
export const PRERENDERED = import.meta.env.SSR ? "" : undefined;
