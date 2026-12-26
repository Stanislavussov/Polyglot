import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import type { PushPermission } from "../lib/push";
import type { TelegramLoginUser } from "../lib/types";
import type { Store } from "./store";

export interface Screenshot {
  /** To show it by. */
  url: string;
  base64: () => Promise<string>;
  /** It is shown no more. */
  drop: () => void;
}

export interface Screenshots {
  /** Light enough to be sent. Fails for a file that is no picture. */
  prepare: (file: Blob) => Promise<Screenshot>;
}

/** Our extension in the learner's browser. */
export interface BrowserExtension {
  /** True once it has taken the code and connected itself. */
  take: (code: string) => Promise<boolean>;
}

/** What the app runs on and in. */
export interface Device {
  /** Opened from the home screen or the desktop, in a window of its own. */
  installed: () => boolean;
  /** Inside Telegram's own browser. */
  inTelegram: () => boolean;
  userAgent: () => string;
  /** 0 without a touch screen. */
  touchPoints: () => number;
}

/** Face ID, a fingerprint or the device's PIN. */
export interface Passkeys {
  work: () => boolean;
  make: (request: PublicKeyCredentialCreationOptionsJSON) => Promise<RegistrationResponseJSON>;
  use: (request: PublicKeyCredentialRequestOptionsJSON) => Promise<AuthenticationResponseJSON>;
}

export type GoogleReturn =
  | { kind: "none" }
  /** The answer belongs to another page of ours, which reads it from the same address part. */
  | { kind: "elsewhere"; href: string }
  /** `credential` is null when the learner turned back at Google. */
  | { kind: "here"; from: string; credential: string | null }
  /** Not an answer to a sign-in begun in this window: someone else's link could carry their own account. */
  | { kind: "refused" };

/** Signing in at somebody else's: each answer that comes back with the address is read once. */
export interface SignInDoors {
  google: {
    /** Leaves for Google. Throws when the answer could not be told from a stranger's later. */
    open: (clientId: string, lang: string) => void;
    returned: () => GoogleReturn;
  };
  telegram: {
    load: () => Promise<void>;
    /** False: not loaded. Null: its window was closed before the learner confirmed. */
    open: (botId: number, lang: string, onResult: (user: TelegramLoginUser | null) => void) => boolean;
    returned: () => TelegramLoginUser | null;
    /** From the bot's own sign-in button. */
    fromBot: () => TelegramLoginUser | null;
  };
}

export interface PushAddress {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Notices this device shows while the app is closed. */
export interface PushChannel {
  supported: () => boolean;
  permission: () => PushPermission;
  /** Asks for permission when needed, so only from a tap. Null: the learner declined. */
  open: (publicKey: string) => Promise<PushAddress | null>;
  /** The one open now. */
  current: () => Promise<{ endpoint: string; close: () => Promise<unknown> } | null>;
}

/** The app put on the device, as far as the browser can tell and help. */
export interface Installer extends Store<{ offered: boolean; installed: boolean }> {
  /** The browser's own window, which needs this very tap. True: accepted. */
  prompt: () => Promise<boolean>;
  /** Just now, by whatever way. */
  onInstalled: (listener: () => void) => void;
}

/** A newer build of the app, saved on the device and waiting for the learner's "Update". */
export interface Updates extends Store<{ ready: boolean }> {
  watch: () => Promise<void>;
  apply: () => void;
}

export interface Connection extends Store<{ offline: boolean }> {
  onReturn: (listener: () => void) => () => void;
}
