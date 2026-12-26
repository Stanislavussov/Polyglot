import { computed, onMounted, type Ref } from "vue";
import type { LearnFeatures } from "../lib/learn-modes";
import { loadMe } from "./me";
import { featureAccess } from "./paid-features";
import { settings } from "./settings";

export function useLearnFeatures(): Readonly<Ref<LearnFeatures>> {
  onMounted(loadMe);
  return computed(() => ({
    english: settings.value?.learningLangs.includes("en") === true,
    access: featureAccess,
  }));
}
