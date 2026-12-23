import { onMounted, type Ref, ref } from "vue";
import type { LearnFeatures } from "./learn-modes";
import { loadMe, me } from "./me-store";
import type { Me } from "./types";

const from = (learner: Me | null): LearnFeatures => ({
  talk: learner?.features.talk === true,
  liveTalk: learner?.features.liveTalk === true,
  kids: learner?.features.kids === true,
});

// Known already when the menu opened this page: starting from nothing made the late tiles push the others down.
export function useLearnFeatures(): Ref<LearnFeatures> {
  const features = ref(from(me.value));
  onMounted(async () => {
    features.value = from(await loadMe());
  });
  return features;
}
