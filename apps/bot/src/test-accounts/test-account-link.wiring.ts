/**
 * Writes the links of test accounts made in the admin panel to the admins they belong to. Runs on the panel's signal
 * alone: a lost signal or a failed send is not made up for, because the panel shows the same link and it lives an hour.
 */
import { testAccountRepository } from "@polyglot/adapter-db";
import {
  errorFields,
  isSupported,
  logEvent,
  newTraceId,
  runWithTrace,
  type ServiceContainer,
  t,
  testAccountUrl,
} from "@polyglot/core";
import type { Api, RawApi } from "grammy";

export interface TestAccountLinkDeps {
  services: Pick<ServiceContainer, "userRepository">;
  api: Pick<Api<RawApi>, "sendMessage">;
  webAppOrigin: string | undefined;
}

/** Never throws. */
export async function deliverTestAccountLinks({ services, api, webAppOrigin }: TestAccountLinkDeps): Promise<void> {
  if (!webAppOrigin) return;
  await runWithTrace({ traceId: newTraceId(), source: "cron", jobName: "test_account_links" }, async () => {
    try {
      for (const { id, ownerId, token } of await testAccountRepository.takeUntoldLinks(new Date())) {
        const [telegramId, settings] = await Promise.all([
          services.userRepository.getTelegramIdById(ownerId),
          services.userRepository.getSettings(ownerId),
        ]);
        if (telegramId === null) continue;
        const lang = settings && isSupported(settings.interfaceLang) ? settings.interfaceLang : "en";
        const text = `${t("testAccountLink", lang, { id })}\n\n${testAccountUrl(webAppOrigin, token)}`;
        try {
          await api.sendMessage(telegramId, text, { link_preview_options: { is_disabled: true } });
        } catch (err) {
          logEvent("test_account.link_failed", { userId: ownerId, testUserId: id, ...errorFields(err) }, "warn");
        }
      }
    } catch (err) {
      logEvent("test_account.link_failed", errorFields(err), "error");
    }
  });
}
