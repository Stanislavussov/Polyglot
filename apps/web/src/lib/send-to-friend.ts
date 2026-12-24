export const SEND_TO_PARAM = "sendTo";

/** The dictionary opened to pick a word for this friend. */
export function chooseWordUrl(friendId: number): string {
  return `/dictionary/?${SEND_TO_PARAM}=${friendId}`;
}

/** The friend a word is being picked for, or null when the dictionary is simply open. */
export function friendToSendTo(search: string): number | null {
  const id = Number(new URLSearchParams(search).get(SEND_TO_PARAM));
  return Number.isInteger(id) && id > 0 ? id : null;
}
