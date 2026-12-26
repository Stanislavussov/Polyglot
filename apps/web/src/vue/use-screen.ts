import { type ComputedRef, computed, getCurrentScope, onScopeDispose } from "vue";
import type { Services } from "../client/container";
import type { Store } from "../client/store";
import { client } from "./client";

/** A screen of `client/` for as long as the component stands: one that has something to end is ended with it. */
export function useScreen<Options extends unknown[], Screen extends object>(
  create: (services: Services, ...options: Options) => Screen,
  ...options: Options
): Screen {
  const screen = client.open(create, ...options);
  if ("stop" in screen && getCurrentScope()) onScopeDispose(screen.stop as () => void);
  return screen;
}

/** Each part of a screen's state under its own name, for a template to read as it is. */
export function fieldsOf<S extends object>(store: Store<S>): { readonly [Key in keyof S]-?: ComputedRef<S[Key]> } {
  const fields = Object.keys(store.get()).map((key) => [key, computed(() => store.get()[key as keyof S])]);
  return Object.fromEntries(fields);
}
