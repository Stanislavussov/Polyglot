import { onMounted, type Ref, ref } from "vue";
import { loadMe, me } from "./me-store";

// Known already when the menu opened this page: starting from false made the talk tiles push the others down.
export function useTalkFeature(): Ref<boolean> {
  const talk = ref(me.value?.features.talk === true);
  onMounted(async () => {
    talk.value = (await loadMe())?.features.talk === true;
  });
  return talk;
}
