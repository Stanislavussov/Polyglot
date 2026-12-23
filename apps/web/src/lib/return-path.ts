import { loginStartPayload } from "@polyglot/core/login-link";

const LOGIN_PATH = "/login/";
const WELCOME_PATH = "/welcome/";
const HOME = "/translate/";

export function loginUrl(pathname: string, search: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(pathname + search)}`;
}

/** First steps come before any page. One opened with something in its address (a code to use) is worth coming back to. */
export function welcomeUrl(pathname: string, search: string): string {
  return search ? `${WELCOME_PATH}?next=${encodeURIComponent(pathname + search)}` : WELCOME_PATH;
}

/** Only a path on this site: an open redirect would hand a phishing page our login. */
export function returnPath(search: string): string {
  const next = new URLSearchParams(search).get("next");
  if (!next?.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return HOME;
  if (next.startsWith(LOGIN_PATH) || next.startsWith(WELCOME_PATH)) return HOME;
  return next;
}

/** The bot's sign-in link, carrying the page the learner was on: the bot sends them back to it. */
export function botLoginLink(botLoginUrl: string, search: string): string {
  const url = new URL(botLoginUrl);
  url.searchParams.set("start", loginStartPayload(returnPath(search)));
  return url.href;
}
