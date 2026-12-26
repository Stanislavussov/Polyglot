import type { IssueArea, IssueType } from "../lib/types";
import type { Api } from "./api";
import type { Screenshot, Screenshots } from "./device-ports";
import type { Language } from "./language";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

interface Words {
  type: IssueType;
  /** Nothing is picked up front: a guessed area would send the report to the wrong person. */
  area: IssueArea | null;
  description: string;
}

export interface ReportState extends Words {
  open: boolean;
  screenshot: Screenshot | null;
  preparing: boolean;
  screenshotFailed: boolean;
  sending: boolean;
  failed: boolean;
}

export const canSend = ({ sending, preparing, area, description }: ReportState): boolean =>
  !sending && !preparing && area !== null && description.trim().length > 0;

/** The one feedback form of the app: the beta bar opens it over any page, Settings has a row for it. */
export interface Report extends Store<ReportState> {
  show: () => void;
  close: () => void;
  write: (words: Partial<Words>) => void;
  attach: (file: Blob) => Promise<void>;
  detach: () => void;
  send: () => Promise<void>;
}

export function createReport(ports: {
  api: Pick<Api, "report">;
  screenshots: Screenshots;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): Report {
  const { api, screenshots, toasts, language } = ports;
  const { get, set, subscribe } = createStore<ReportState>({
    open: false,
    type: "bug",
    area: null,
    description: "",
    screenshot: null,
    preparing: false,
    screenshotFailed: false,
    sending: false,
    failed: false,
  });

  function keep(screenshot: Screenshot | null): void {
    get().screenshot?.drop();
    set({ screenshot });
  }

  return {
    get,
    subscribe,
    show: () => set({ open: true, failed: false }),
    close: () => set({ open: false }),
    write: set,
    async attach(file) {
      set({ preparing: true, screenshotFailed: false });
      try {
        keep(await screenshots.prepare(file));
      } catch {
        set({ screenshotFailed: true });
      } finally {
        set({ preparing: false });
      }
    },
    detach: () => keep(null),
    async send() {
      const { type, area, description, screenshot } = get();
      if (!canSend(get()) || area === null) return;
      set({ sending: true, failed: false });
      try {
        await api.report({
          type,
          area,
          description: description.trim(),
          ...(screenshot ? { screenshot: await screenshot.base64() } : {}),
        });
        toasts.done(language.t("web.report.sent"));
        set({ open: false, area: null, description: "" });
        keep(null);
      } catch {
        set({ failed: true });
      } finally {
        set({ sending: false });
      }
    },
  };
}
