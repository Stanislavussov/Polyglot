import { onScopeDispose, type ShallowRef, shallowRef } from "vue";
import type { Store } from "../client/store";

/** Vue's way into a screen of `client/`: the ref always holds its latest state. */
export function useStore<S extends object>(store: Store<S>): Readonly<ShallowRef<S>> {
  const state = shallowRef(store.get()) as ShallowRef<S>;
  onScopeDispose(
    store.subscribe(() => {
      state.value = store.get();
    }),
  );
  return state;
}
