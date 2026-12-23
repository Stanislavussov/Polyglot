const FRIENDS_PAGE = "/friends/";

/** The token in an invite link's address, or null for any other address. */
export function inviteTokenIn(path: string): string | null {
  const url = new URL(path, "https://site.invalid");
  return url.pathname === FRIENDS_PAGE ? url.searchParams.get("invite")?.trim() || null : null;
}

export function inviteLink(origin: string, token: string): string {
  return `${origin}${FRIENDS_PAGE}?invite=${encodeURIComponent(token)}`;
}

export function telegramShareLink(link: string, message: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(message)}`;
}

export function emailShareLink(link: string, subject: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${subject}\n\n${link}`)}`;
}
