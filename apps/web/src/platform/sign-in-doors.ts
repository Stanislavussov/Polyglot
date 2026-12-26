import type { SignInDoors } from "../client/device-ports";
import { startGoogleSignIn, takeGoogleReturn } from "./google-sign-in";
import {
  loadTelegramWidget,
  openTelegramLogin,
  takeTelegramButtonLogin,
  takeTelegramRedirect,
} from "./telegram-sign-in";

export const signInDoors: SignInDoors = {
  google: { open: startGoogleSignIn, returned: takeGoogleReturn },
  telegram: {
    load: loadTelegramWidget,
    open: openTelegramLogin,
    returned: takeTelegramRedirect,
    fromBot: takeTelegramButtonLogin,
  },
};
