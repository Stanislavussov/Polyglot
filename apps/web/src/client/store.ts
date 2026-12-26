/**
 * What a screen knows, apart from what draws it. The shape is the one React's `useSyncExternalStore(subscribe, get)`
 * takes as it is; Vue reads it through `lib/use-store.ts`. Every change is a new object, or neither would redraw.
 */
export interface Store<S> {
  get: () => S;
  subscribe: (listener: () => void) => () => void;
}

export interface OwnStore<S> extends Store<S> {
  set: (change: Partial<S>) => void;
}

export function createStore<S extends object>(initial: S): OwnStore<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(change) {
      state = { ...state, ...change };
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
