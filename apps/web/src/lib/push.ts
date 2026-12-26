export type PushPermission = "granted" | "denied" | "default";

/** What the app shell does on open for an installed app still delivering to Telegram. */
export type AutoSwitchAction = "subscribe" | "offer" | "none";

export interface AutoSwitchInput {
  standalone: boolean;
  supported: boolean;
  pushAvailable: boolean;
  notificationsEnabled: boolean;
  channel: "bot" | "web";
  permission: PushPermission;
  dismissed: boolean;
}

/**
 * The owner's rule: an installed app takes over reminders the learner already gets, once per device.
 * With permission granted it switches silently; otherwise it asks once with a button,
 * because iOS lets only a tap open the permission prompt.
 */
export function decideAutoSwitch(input: AutoSwitchInput): AutoSwitchAction {
  if (!input.standalone || !input.supported || !input.pushAvailable) return "none";
  // `dismissed` also covers "chose Telegram": without it every open of the app undid that choice.
  if (!input.notificationsEnabled || input.channel !== "bot" || input.dismissed) return "none";
  if (input.permission === "granted") return "subscribe";
  if (input.permission === "default") return "offer";
  return "none";
}
