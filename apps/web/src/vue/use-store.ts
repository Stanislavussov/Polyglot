import { type ComputedRef, computed, type ShallowRef, shallowRef } from "vue";
import { type Store, watchStores } from "../client/store";

// Everything Vue has to know of `client/`: a store read while something is drawn or computed is followed, and its change
// redraws. So a component may call any function of a screen from its template.
const changes = new WeakMap<object, ShallowRef<number>>();
function changesOf(store: object): ShallowRef<number> {
  let count = changes.get(store);
  if (!count) {
    count = shallowRef(0);
    changes.set(store, count);
  }
  return count;
}
watchStores({
  read: (store) => void changesOf(store).value,
  changed(store) {
    changesOf(store).value++;
  },
});

/** The latest state of a screen, `state.value.busy` in a script and `state.busy` in a template. */
export function useStore<S extends object>(store: Store<S>): ComputedRef<S> {
  return computed(() => store.get());
}
