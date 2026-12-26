import { LEARNER_PLAN_HEADER } from "@polyglot/core/web-release";

type PlanListener = (plan: string) => void;
let listener: PlanListener | null = null;

/** `me-store` listens here: `api` cannot import it, as it asks through `api` itself. */
export function onServerPlan(next: PlanListener): void {
  listener = next;
}

/** Every answer to a signed-in learner names the plan they have right now. */
export function noteServerPlan(response: Response): void {
  const plan = response.headers.get(LEARNER_PLAN_HEADER);
  if (plan) listener?.(decodeURIComponent(plan));
}
