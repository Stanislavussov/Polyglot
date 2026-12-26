import type { LockBook, LockLang } from "@polyglot/core/lock-books";
import type { LockLibrary } from "../client/ports";
import { loadPart } from "./load-part";

const FILES: Record<LockLang, () => Promise<{ default: LockBook }>> = {
  en: () => import("@polyglot/core/lock-books/en.json"),
  ru: () => import("@polyglot/core/lock-books/ru.json"),
  uk: () => import("@polyglot/core/lock-books/uk.json"),
  es: () => import("@polyglot/core/lock-books/es.json"),
  fr: () => import("@polyglot/core/lock-books/fr.json"),
  de: () => import("@polyglot/core/lock-books/de.json"),
  it: () => import("@polyglot/core/lock-books/it.json"),
  pt: () => import("@polyglot/core/lock-books/pt.json"),
  pl: () => import("@polyglot/core/lock-books/pl.json"),
  cs: () => import("@polyglot/core/lock-books/cs.json"),
  kk: () => import("@polyglot/core/lock-books/kk.json"),
};

export const lockLibrary: LockLibrary = {
  read: async (lang) => (await loadPart(`lock-book-${lang}`, FILES[lang])).default,
};
