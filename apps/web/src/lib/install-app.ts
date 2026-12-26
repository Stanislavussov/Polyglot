import { t } from "../vue/i18n";
import { currentGuideKind, openInstallGuide, promptInstall } from "../vue/pwa-runtime";
import { toast } from "../vue/toast";

/** The browser's own install window needs the very tap that asks for it; every other browser gets the walk-through. */
export async function installApp(): Promise<void> {
  if (currentGuideKind() !== "prompt") {
    openInstallGuide(false);
    return;
  }
  if (await promptInstall()) toast(t("web.pwa.installed"));
}
