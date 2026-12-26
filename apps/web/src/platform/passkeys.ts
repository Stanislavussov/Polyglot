import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import type { Passkeys } from "../client/device-ports";
import { device } from "./device";

export const passkeys: Passkeys = {
  // Telegram's own browser may offer passkeys, but its app is not allowed to use this site's.
  work: () => browserSupportsWebAuthn() && !device.inTelegram(),
  make: (optionsJSON) => startRegistration({ optionsJSON }),
  use: (optionsJSON) => startAuthentication({ optionsJSON }),
};
