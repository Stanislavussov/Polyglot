/**
 * Port interface for the Product Event Repository.
 *
 * Product events answer "what do people actually do here" — who reached the
 * paywall, who picked a plan, who paid, which features get used and which get
 * refused. That is a different question from the technical event stream in
 * `@docs/agents/observability.md`, which answers "what did the process do".
 * Loki can only be grepped and its records expire with the container's log
 * horizon; these rows aggregate in SQL and render in the admin panel.
 *
 * Two columns carry everything on purpose: a closed `event` vocabulary and a
 * short `context` string drawn from an already-bounded set (a plan name, a
 * feature key, a command, a mode). No jsonb payload — a free-form blob is what
 * turns a product-metrics table into an unqueryable landfill.
 *
 * The aggregate reads are not part of the DI contract: they live in the admin
 * surface and use the adapter directly, as with language detection.
 */

/**
 * The closed event vocabulary. Adding a member here is the whole cost of
 * tracking something new — the table, the retention sweep and the admin
 * aggregates are all generic over it.
 */
export const PRODUCT_EVENTS = [
  /** The plan comparison was opened. `context`: the feature that gated, or `cta` / `settings`. */
  "paywall.shown",
  /** A plan button was tapped on that screen. `context`: plan name. */
  "plan.selected",
  /** Checkout succeeded and the subscription is live. `context`: plan name. */
  "plan.confirmed",
  /** The user backed out at the confirmation step. `context`: unset — the button carries no plan. */
  "plan.canceled",
  /** A purchase was refused as a same-or-cheaper switch. `context`: target plan name. */
  "plan.downgrade_blocked",
  /** A paid feature was used by someone entitled to it. `context`: feature key. */
  "feature.used",
  /**
   * Any feature was used, paid or free. `context`: a `ProductFeature`, see `featureContext`.
   * Games and modes are not counted here: `practice.started` is their use.
   */
  "feature.run",
  /** A paid feature was refused for want of a plan. `context`: feature key. */
  "feature.locked",
  /** A usage ceiling was hit. `context`: `translation`, `video`, `mentor`, `grammar_check` or `daily_ceiling`. */
  "limit.reached",
  /** A slash command ran. `context`: command name, without the slash. */
  "command.used",
  /** The chat switched text-routing mode. `context`: the mode switched INTO. */
  "mode.switched",
  /**
   * The funnel of every game and learning mode. `context`: a `PracticeMode`, as `bot.<mode>` in the bot.
   * Kids mode is counted with no user: nothing about a child is stored with an account.
   */
  "practice.opened",
  "practice.started",
  "practice.finished",
  "practice.saved",
] as const;

export type ProductEvent = (typeof PRODUCT_EVENTS)[number];

export interface RecordProductEventInput {
  /** Absent only for an update that never resolved to a user (pre-auth failure). */
  userId?: number;
  event: ProductEvent;
  /** Short discriminator; see the per-event notes above. */
  context?: string;
  /** The user's plan AT THE TIME of the event — the funnel needs who they were, not who they became. */
  plan?: string;
  /** When it happened, if it reached the server later. */
  at?: Date;
}

export interface ProductEventRepository {
  record(input: RecordProductEventInput): Promise<void>;
  /** One person's events with any of these contexts. */
  countForUser(userId: number, event: ProductEvent, contexts: readonly string[], since: Date): Promise<number>;
  /** When the learner was last in each `PracticeMode` of the website, before this moment. */
  lastPractised(userId: number, before: Date): Promise<{ mode: string; at: Date }[]>;
}
