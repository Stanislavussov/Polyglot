import type { FirstStepId } from "../client/first-steps";

/** In the list. */
export const STEP_LABEL: Record<FirstStepId, string> = {
  setup: "web.firstSteps.setup",
  path: "web.firstSteps.plan",
  reminders: "web.firstSteps.reminders",
  pick: "web.firstSteps.pick",
  monster: "web.firstSteps.monster",
};

/** For a sheet the list opened: the list is closed by now, so back to its button, which goes away with the last step. */
export function returnToFirstSteps(event: Event): void {
  event.preventDefault();
  (document.getElementById("first-steps") ?? document.querySelector("main"))?.focus();
}
