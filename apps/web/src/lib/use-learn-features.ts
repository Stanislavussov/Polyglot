import { customsLanguage } from "@polyglot/core/word-customs";
import { computed, onMounted, type Ref, ref } from "vue";
import type { LearnFeatures } from "./learn-modes";
import { loadMe, me } from "./me-store";
import { settings } from "./settings-store";
import type { Me } from "./types";

const from = (learner: Me | null): Omit<LearnFeatures, "customs"> => ({
  talk: learner?.features.talk === true,
  liveTalk: learner?.features.liveTalk === true,
  kids: learner?.features.kids === true,
});

// Known already when the menu opened this page: starting from nothing made the late tiles push the others down.
export function useLearnFeatures(): Readonly<Ref<LearnFeatures>> {
  const features = ref(from(me.value));
  onMounted(async () => {
    features.value = from(await loadMe());
  });
  return computed(() => ({
    ...features.value,
    customs: customsLanguage(settings.value?.learningLangs ?? [], settings.value?.nativeLang) !== null,
  }));
}
