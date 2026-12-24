# Web login audit — 2026-12-08

Scope: `apps/web` sign-in (login page, Settings → Ways to sign in) and the `apps/web-api`
auth routes behind it. Trigger: "Telegram login doesn't work on the first try".

## Root cause: CSP blocked Telegram's fallback request

`Telegram.Login.auth` opens a popup on `oauth.telegram.org`. When the popup closes without
posting `auth_result` to the opener (a first-ever sign-in after the phone confirmation, and on
phones where the popup becomes a tab), the widget asks `https://oauth.telegram.org/auth/get`
for the finished login with an XHR. Our CSP had `connect-src 'self' https://accounts.google.com/gsi/`,
so that request was refused, the widget called back with `false`, and the page silently did
nothing. A second click worked because by then Telegram already knew the browser and answered
through the popup message. Fixed in `apps/web-api/src/csp.ts` (covered by `csp.test.ts`).

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | 🔴 | CSP `connect-src` missed `oauth.telegram.org` — first sign-in silently failed (above). | Fixed |
| 2 | 🟠 | A `false` from Telegram (cancelled, or not confirmed) was ignored: no message, the learner just waited. | Fixed: a calm "Telegram didn't confirm…" notice |
| 3 | 🟠 | When Telegram returns to our page with `#tgAuthResult=…` instead of messaging the opener, nothing read it. | Fixed: `takeTelegramRedirect` hands it to the opener or signs in on the spot (login page and Settings) |
| 4 | 🟠 | The Google button loaded only after Telegram's script: a blocked or slow `telegram.org` hid Google too, and a load error showed "Sign-in did not work". | Fixed: each provider loads on its own; its button waits, disabled, until it is ready |
| 5 | 🟡 | A failed script load stayed cached as a rejected promise, so retrying never re-fetched. | Fixed |
| 6 | 🟡 | Telegram and Google buttons looked unrelated (teal solid vs. the button Google draws in its own iframe, with its own font); Settings used a third style. | Fixed: one `SignInButtons` component; both buttons are ours (40px pill, logo left, "Continue with …"), light and dark. Google now goes through its token client; the server checks the access token with Google's tokeninfo (audience = our client id), and still accepts ID tokens from pages opened before the deploy |
| 7 | 🟡 | No feedback between the provider callback and the redirect. | Fixed: "Signing you in…" with buttons disabled |
| 8 | 🟡 | The Telegram popup ignored the page language. | Fixed: `lang` passed to `Telegram.Login.auth` |
| 9 | ⚪ | No Terms of Service / Privacy Policy pages exist, so the login page cannot link them as big products do. | Open — needs the documents first |
| 10 | ⚪ | Telegram's fallback XHR relies on third-party cookies for `oauth.telegram.org`; browsers that block them (Safari, Chrome with 3PC off) still depend on the popup message or the `#tgAuthResult` return. | Accepted — Telegram's design |

## Google sign-in

> Superseded on 24 Dec 2026: a full-page visit replaced the popup (`@docs/agents/architecture.md`, Accounts).

- Before: Google's own button (an iframe), ID token checked against Google's keys, issuer,
  expiry and audience — correct, but the button could not match the Telegram one.
- Now: our button calls `google.accounts.oauth2.initTokenClient` (scope `openid profile`, no
  client secret needed); `createGoogleVerifier` asks Google's `tokeninfo` and refuses any token
  whose `aud` is not our client id — the check that stops a token another app obtained for
  the same person. The first name comes from `userinfo`; if it cannot be read the sign-in
  still succeeds without it.
- Closing Google's window shows nothing, as on big sites; an error from our server shows
  "Sign-in did not work".
- CSP is unchanged: Google lists the same `script-src`/`frame-src`/`connect-src` under
  `/gsi/` for the token model. No COOP header is set, which the popup needs.
- Note: the first Google sign-in now shows Google's consent screen ("share your name and
  profile picture"), which the One Tap–style button did not. That is Google's rule for this
  model; afterwards the window closes on its own.

## Checked and fine

- Hash check (`verifyTelegramLogin`): HMAC-SHA256 with SHA-256(bot token), timing-safe compare,
  5-minute freshness, 30 s future skew.
- Session cookie: `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Strict`; JWT carries only the
  user id and the user row is re-read on every request.
- CSRF: `originGuard` on every non-GET; login routes rate-limited (20/min).
- No `unsafe-eval`: the embedded widget (which evals `data-onauth`) stays unused.
- Linking never merges two accounts (409 `taken`).
