import { type InvitationId, isResting, type Seen, seenAt } from "./banner";

const SEEN_KEY = "web.banner.seen";
/** Read by the inline script in BaseLayout. */
const HEIGHT_KEY = "bannerHeight:";

function readSeen(): Partial<Record<InvitationId, Seen>> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Partial<Record<InvitationId, Seen>>;
  } catch {
    return {};
  }
}

export const restsNow = (id: InvitationId): boolean => isResting(readSeen()[id], Date.now());

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage off: the invitation does not rest, and the loading page keeps the room of the beta line.
  }
}

export function rememberSeen(id: InvitationId): void {
  const seen = readSeen();
  write(SEEN_KEY, JSON.stringify({ ...seen, [id]: seenAt(seen[id], Date.now()) }));
}

/** The room the loading page keeps on the next visit, so that nothing moves when the app takes over. */
export function rememberHeight(height: number, line: boolean): void {
  write(HEIGHT_KEY + window.location.pathname, JSON.stringify({ height, line }));
}
