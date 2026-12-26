import { Crosshair, History, MessageCircleQuestion, Send } from "lucide-vue-next";
import { type Component, computed, watch } from "vue";
import { createWordExplore, type ExploreAction, type ExploreOptions, subjectKey } from "../client/word-explore";
import type { BarAction } from "./action-bar";
import { t } from "./i18n";
import { fieldsOf, useScreen } from "./use-screen";

const ICONS: Record<ExploreAction["key"], Component> = {
  clarify: Crosshair,
  mentor: MessageCircleQuestion,
  etymology: History,
  share: Send,
};

/** What a word card offers beyond the word (`client/word-explore.ts`), with the icons and names of its actions. */
export function useWordExplore(subject: ExploreOptions["subject"], options: Omit<ExploreOptions, "subject"> = {}) {
  const explore = useScreen(createWordExplore, { subject, ...options });
  watch(() => subjectKey(subject()), explore.renew);
  const { question, clarifyText, ...fields } = fieldsOf(explore);
  return {
    ...fields,
    question: computed({ get: () => question.value, set: explore.setQuestion }),
    clarifyText: computed({ get: () => clarifyText.value, set: explore.setClarifyText }),
    eligible: computed(explore.eligible),
    headword: computed(explore.headword),
    menuLabel: computed(() => t(explore.menuLabel())),
    retranslating: computed(() => fields.busy.value === "clarify"),
    actions: computed<BarAction[]>(() =>
      explore.actions().map(({ key, label, hue, locked, run }) => ({
        key,
        label: t(label),
        icon: ICONS[key],
        hue,
        locked,
        onSelect: run,
      })),
    ),
    gateOf: explore.gateOf,
    loadEtymology: explore.loadEtymology,
    foldEtymology: explore.foldEtymology,
    ask: explore.ask,
    clarify: explore.clarify,
    open: explore.open,
    close: explore.close,
  };
}

export type WordExplore = ReturnType<typeof useWordExplore>;
