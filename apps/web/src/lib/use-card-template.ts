import { computed, ref } from "vue";
import { api } from "../platform/api";
import { missingFields } from "./card-template";
import type { TemplateFields, TemplateState } from "./types";

/** The learner's card template, edited from the card itself: every change is saved at once and shows on the card. */
export function useCardTemplate() {
  // null until the sheet is first opened: the server already trims every card it sends.
  const fields = ref<TemplateFields | null>(null);
  const custom = ref(false);
  const failed = ref(false);
  const saving = ref(false);
  const madeWith = ref<TemplateFields | null>(null);
  let stored: TemplateState | null = null;
  let changed = false;

  const missing = computed(() => (fields.value && madeWith.value ? missingFields(madeWith.value, fields.value) : []));

  function adopt(next: TemplateState): void {
    stored = next;
    fields.value = { ...next.fields };
    custom.value = next.custom;
  }

  async function load(): Promise<void> {
    failed.value = false;
    // A change still on its way is newer than what the server would answer.
    if (saving.value) return;
    try {
      adopt(await api.template());
      madeWith.value ??= fields.value && { ...fields.value };
    } catch {
      failed.value = true;
    }
  }

  // One request at a time: quick taps sent side by side could land out of order and store an older choice.
  async function set(next: TemplateFields): Promise<void> {
    fields.value = next;
    changed = true;
    if (saving.value) return;
    saving.value = true;
    failed.value = false;
    try {
      while (changed && fields.value) {
        changed = false;
        stored = await api.saveTemplate({ ...fields.value });
        custom.value = stored.custom;
      }
    } catch {
      failed.value = true;
      if (stored) adopt(stored);
    } finally {
      changed = false;
      saving.value = false;
    }
  }

  async function reset(): Promise<void> {
    if (saving.value) return;
    saving.value = true;
    failed.value = false;
    try {
      adopt(await api.resetTemplate());
    } catch {
      failed.value = true;
    } finally {
      saving.value = false;
    }
  }

  /** `fresh`: just made by the server with the current template; a card from history was made with an unknown one. */
  function cardShown(fresh: boolean): void {
    madeWith.value = fresh && fields.value ? { ...fields.value } : null;
  }

  return { fields, custom, failed, saving, missing, load, set, reset, cardShown };
}

export type CardTemplate = ReturnType<typeof useCardTemplate>;
