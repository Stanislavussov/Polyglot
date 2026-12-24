import { t } from "./i18n";
import { currentGuideKind, openInstallGuide, promptInstall } from "./pwa-runtime";
import { toast } from "./toast";

/** The browser's own install window needs the very tap that asks for it; every other browser gets the walk-through. */
export async function installApp(): Promise<void> {
  if (currentGuideKind() !== "prompt") {
    openInstallGuide(false);
    return;
  }
  if (await promptInstall()) toast(t("web.pwa.installed"));
}
