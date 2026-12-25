import { computed, onMounted, type Ref } from "vue";
import type { LearnFeatures } from "./learn-modes";
import { loadMe } from "./me-store";
import { featureAccess } from "./paid-features";
import { settings } from "./settings-store";

export function useLearnFeatures(): Readonly<Ref<LearnFeatures>> {
  onMounted(loadMe);
  return computed(() => ({
    english: settings.value?.learningLangs.includes("en") === true,
    access: featureAccess,
  }));
}
