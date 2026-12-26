import { missingFields } from "../lib/card-template";
import type { TemplateFields, TemplateState, TranslateResult } from "../lib/types";
import type { Api } from "./api";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

export interface CardTemplateState {
  /** Null until it is first asked for: the server already trims every card it sends. */
  fields: TemplateFields | null;
  custom: boolean;
  failed: boolean;
  saving: boolean;
  /** What the card on screen was made with; null when nobody knows. */
  madeWith: TemplateFields | null;
}

export interface CardTemplate extends Store<CardTemplateState> {
  load: () => Promise<void>;
  change: (fields: TemplateFields) => Promise<void>;
  reset: () => Promise<void>;
  /** `fresh`: just made by the server with the current template; a card from history was made with an unknown one. */
  cardShown: (fresh: boolean) => void;
}

/** The parts the learner wants that the card on screen was made without. */
export const missingParts = ({ fields, madeWith }: CardTemplateState) =>
  fields && madeWith ? missingFields(madeWith, fields) : [];

/** The learner's card template, edited from the card itself: every change is saved at once and shows on the card. */
export function createCardTemplate({
  api,
}: {
  api: Pick<Api, "template" | "saveTemplate" | "resetTemplate">;
}): CardTemplate {
  const { get, set, subscribe } = createStore<CardTemplateState>({
    fields: null,
    custom: false,
    failed: false,
    saving: false,
    madeWith: null,
  });
  let stored: TemplateState | null = null;
  let changed = false;

  function adopt(next: TemplateState): void {
    stored = next;
    set({ fields: next.fields, custom: next.custom });
  }

  return {
    get,
    subscribe,
    async load() {
      set({ failed: false });
      // A change still on its way is newer than what the server would answer.
      if (get().saving) return;
      try {
        adopt(await api.template());
        set({ madeWith: get().madeWith ?? get().fields });
      } catch {
        set({ failed: true });
      }
    },
    // One request at a time: quick taps sent side by side could land out of order and store an older choice.
    async change(fields) {
      set({ fields });
      changed = true;
      if (get().saving) return;
      set({ saving: true, failed: false });
      try {
        for (let next = get().fields; changed && next; next = get().fields) {
          changed = false;
          stored = await api.saveTemplate(next);
          set({ custom: stored.custom });
        }
      } catch {
        set({ failed: true });
        if (stored) adopt(stored);
      } finally {
        changed = false;
        set({ saving: false });
      }
    },
    async reset() {
      if (get().saving) return;
      set({ saving: true, failed: false });
      try {
        adopt(await api.resetTemplate());
      } catch {
        set({ failed: true });
      } finally {
        set({ saving: false });
      }
    },
    cardShown: (fresh) => set({ madeWith: fresh ? get().fields : null }),
  };
}

export interface TemplateEditor
  extends Store<{
    preview: TranslateResult | null;
    previewFailed: boolean;
    /** Belongs to the visit that saved. */
    saved: boolean;
  }> {
  template: CardTemplate;
  opened: () => void;
  stop: () => void;
}

/** The same template in Settings, over a sample card. */
export function createTemplateEditor(ports: {
  api: Pick<Api, "template" | "saveTemplate" | "resetTemplate" | "previewTemplate">;
  settings: Pick<SettingsScreen, "get" | "subscribe">;
}): TemplateEditor {
  const { api, settings } = ports;
  const template = createCardTemplate(ports);
  const { get, set, subscribe } = createStore<ReturnType<TemplateEditor["get"]>>({
    preview: null,
    previewFailed: false,
    saved: false,
  });

  // Quick taps overlap: only the answer to the latest one may draw the card.
  let asked = 0;
  async function draw(fields: TemplateFields): Promise<void> {
    const mine = ++asked;
    set({ previewFailed: false });
    try {
      const preview = await api.previewTemplate(fields);
      if (mine === asked) set({ preview });
    } catch {
      if (mine === asked) set({ previewFailed: true });
    }
  }

  // The sample is written in the interface language, which Settings can change.
  const drawnWith = () => ({ fields: template.get().fields, lang: settings.get().settings?.interfaceLang });
  let drawn = drawnWith();
  let saving = false;
  function follow(): void {
    const now = template.get();
    if (now.saving !== saving) {
      saving = now.saving;
      set({ saved: !saving && !now.failed });
    }
    const next = drawnWith();
    if (next.fields === drawn.fields && next.lang === drawn.lang) return;
    drawn = next;
    if (next.fields) void draw(next.fields);
  }
  const ends = [template.subscribe(follow), settings.subscribe(follow)];

  return {
    get,
    subscribe,
    template,
    opened: () => set({ saved: false }),
    stop() {
      for (const end of ends) end();
    },
  };
}
