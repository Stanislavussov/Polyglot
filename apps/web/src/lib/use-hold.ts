import { onScopeDispose, ref } from "vue";

/** What holds the button: a pointer by its id, or a key. */
type Holder = number | "key";

/** A press that counts only when it lasts. `left` is the whole seconds still to go, null while nothing is held. */
export function useHold({ seconds, held, short }: { seconds: number; held: () => void; short: () => void }) {
  const left = ref<number | null>(null);
  let holder: Holder | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;

  function stop(): void {
    clearInterval(timer);
    holder = null;
    left.value = null;
  }

  /** A second finger neither restarts the count nor, let go, ends it. */
  function press(by: Holder): void {
    if (holder !== null) return;
    holder = by;
    left.value = seconds;
    timer = setInterval(() => {
      left.value = (left.value ?? 1) - 1;
      if (left.value > 0) return;
      stop();
      held();
    }, 1000);
  }

  function release(by: Holder): void {
    if (holder !== by) return;
    stop();
    short();
  }

  onScopeDispose(stop);

  return { left, press, release };
}
