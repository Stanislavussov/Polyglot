const LOGIN_PATH = "/login/";
const HOME = "/translate/";

export function loginUrl(pathname: string, search: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(pathname + search)}`;
}

/** Only a path on this site: an open redirect would hand a phishing page our login. */
export function afterLogin(search: string): string {
  const next = new URLSearchParams(search).get("next");
  if (!next?.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return HOME;
  if (next.startsWith(LOGIN_PATH)) return HOME;
  return next;
}
