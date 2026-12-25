/**
 * Raise by one only in a change that a site page saved on a device before it cannot work with: an API it calls
 * is gone or answers differently, or a broken page must not stay in use. Such a page then closes itself behind
 * "Update"; every other release is merely offered.
 */
export const WEB_RELEASE = 1;

/** The site's API sends its release in every answer. */
export const WEB_RELEASE_HEADER = "x-web-release";

/** The learner's plan at the time of the answer (URI-encoded), so an open page notices that it changed elsewhere. */
export const LEARNER_PLAN_HEADER = "x-learner-plan";
