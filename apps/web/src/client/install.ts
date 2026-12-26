import {
  type GuideExit,
  type GuideKind,
  type GuideOffer,
  guideKind,
  offerAfter,
  shouldOfferGuide,
} from "../lib/install-guide";
import type { Device, Installer } from "./device-ports";
import type { FirstSteps } from "./first-steps";
import type { Language } from "./language";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

const OFFER_KEY = "polyglot.install.offer";

export interface InstallState {
  /** The walk-through, opened by itself on a visit (`auto`) or from Settings. */
  guide: { open: boolean; auto: boolean };
  /** This visit's offer is answered: the strip above the page, or the guide it opened. */
  answered: boolean;
}

/** Putting the app on the device: the browser's own window where there is one, a walk-through elsewhere. */
export interface Install extends Store<InstallState> {
  /** Which walk-through fits here; "none" when there is nothing left to install. */
  kind: () => GuideKind;
  /** Whether this visit offers it. */
  offered: (page: { onboarding: boolean }) => boolean;
  /** From the learner's own wish: Settings, the menu. */
  begin: () => Promise<void>;
  /** From the offer. */
  accept: () => Promise<void>;
  /** From the walk-through that has the browser's window in it. */
  finish: () => Promise<void>;
  answer: (exit: GuideExit) => void;
  close: (exit: GuideExit) => void;
}

export function createInstall(ports: {
  installer: Installer;
  device: Device;
  storage: DeviceStorage;
  firstSteps: Pick<FirstSteps, "installOfferDue">;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): Install {
  const { installer, device, storage, firstSteps, toasts, language } = ports;
  const { get, set, subscribe } = createStore<InstallState>({
    guide: { open: false, auto: false },
    answered: false,
  });

  // With the storage off nothing is kept, and the guide simply offers itself again next visit.
  function readOffer(): GuideOffer {
    try {
      return JSON.parse(storage.get(OFFER_KEY) ?? "{}") as GuideOffer;
    } catch {
      return {};
    }
  }
  const writeOffer = (exit: GuideExit) => storage.set(OFFER_KEY, JSON.stringify(offerAfter(exit, Date.now())));
  // Outside Safari the installed app and the browser share storage: opening the app once quiets the browser's offer.
  if (device.installed()) writeOffer("done");
  // Read once per visit: a "Not now" from another tab waits for the next visit, not this one.
  const offer = readOffer();

  function answer(exit: GuideExit): void {
    set({ answered: true });
    writeOffer(exit);
  }
  installer.onInstalled(() => answer("done"));

  function close(exit: GuideExit): void {
    const { auto } = get().guide;
    set({ guide: { open: false, auto } });
    // Finishing or declining for good is remembered from Settings too; a mere close there leaves the visit offer alone.
    if (exit !== "later" || auto) answer(exit);
  }

  function kind(): GuideKind {
    const { installed, offered } = installer.get();
    if (installed) return "none";
    return guideKind({
      userAgent: device.userAgent(),
      maxTouchPoints: device.touchPoints(),
      standalone: device.installed(),
      hasPrompt: offered,
      inAppBridge: device.inTelegram(),
    });
  }

  async function prompt(): Promise<boolean> {
    const accepted = await installer.prompt();
    if (accepted) toasts.done(language.t("web.pwa.installed"));
    return accepted;
  }

  return {
    get,
    subscribe,
    kind,
    answer,
    close,
    offered: ({ onboarding }) =>
      firstSteps.installOfferDue() &&
      !get().answered &&
      shouldOfferGuide({ kind: kind(), onboarding, offer, now: Date.now() }),
    async begin() {
      if (kind() === "prompt") await prompt();
      else set({ guide: { open: true, auto: false } });
    },
    async accept() {
      if (kind() === "prompt") answer((await prompt()) ? "done" : "later");
      // Closing it answers the offer too.
      else set({ guide: { open: true, auto: true } });
    },
    async finish() {
      close((await prompt()) ? "done" : "later");
    },
  };
}
