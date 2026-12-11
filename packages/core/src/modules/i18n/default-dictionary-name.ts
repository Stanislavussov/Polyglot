import { isSupported, t } from "./i18n.js";

/** What a learner's main dictionary is called until they rename it: in their native language, English when we have no such locale. */
export function defaultDictionaryName(nativeLang: string | undefined): string {
  return t("dictionaryDefaultName", nativeLang && isSupported(nativeLang) ? nativeLang : "en");
}
