/**
 * What a screen knows, apart from what draws it. The shape is the one React's `useSyncExternalStore(subscribe, get)`
 * takes as it is; Vue reads it through `vue/use-store.ts`. Every change is a new object, or neither would redraw.
 */
export interface Store<S> {
  get: () => S;
  subscribe: (listener: () => void) => () => void;
}

export interface OwnStore<S> extends Store<S> {
  set: (change: Partial<S>) => void;
}

/** Hears which stores are read and changed. */
export interface Watcher {
  read: (store: object) => void;
  changed: (store: object) => void;
}
let watcher: Watcher | null = null;

/**
 * For a library that redraws by what a picture has read, as Vue does: with it a function of `client/` called from a
 * template is followed like any other value. A library that subscribes by hand, as React does, has no use for it.
 */
export function watchStores(next: Watcher): void {
  watcher = next;
}

export function createStore<S extends object>(initial: S): OwnStore<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  const own = {};
  return {
    get() {
      watcher?.read(own);
      return state;
    },
    set(change) {
      state = { ...state, ...change };
      watcher?.changed(own);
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

/** Runs `act` each time what `read` says of the store becomes true. Goes on until the returned function is called. */
export function onTurn(store: Pick<Store<unknown>, "subscribe">, read: () => boolean, act: () => void): () => void {
  let was = read();
  return store.subscribe(() => {
    const is = read();
    const turned = is && !was;
    was = is;
    if (turned) act();
  });
}

/** Made when first asked for, and then always the same one. */
export function once<T>(make: () => T): () => T {
  let made: { it: T } | null = null;
  return () => {
    made ??= { it: make() };
    return made.it;
  };
}
