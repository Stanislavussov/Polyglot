import { onMounted, type Ref, ref } from "vue";
import type { TalkFeatures } from "./learn-modes";
import { loadMe, me } from "./me-store";

const NONE: TalkFeatures = { talk: false, liveTalk: false };

// Known already when the menu opened this page: starting from none made these tiles push the others down.
export function useTalkFeatures(): Ref<TalkFeatures> {
  const features = ref<TalkFeatures>(me.value?.features ?? NONE);
  onMounted(async () => {
    features.value = (await loadMe())?.features ?? NONE;
  });
  return features;
}
