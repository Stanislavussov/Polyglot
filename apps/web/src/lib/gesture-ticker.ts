// iOS plays the switch tick (the only haptic a page has there) only while a user gesture is being handled, and a
// sliding finger's pointermove is not one: the tap on release buzzed, the ticks along the dock never did. Two ways in:
// a touchmove handler (pointer and touch events are dispatched apart), and timers — WebKit forwards the gesture of the
// event that set a timer to its callback for up to a second (UserGestureToken::maximumIntervalForUserGestureForwarding),
// so a chain of short timers started by touchstart can play ticks for a slide's first second.
const CARRY_MS = 1000;
const PUMP_MS = 16;

export interface GestureTicker {
  begin(): void;
  request(): void;
  flush(): void;
  end(): void;
}

export function createGestureTicker(
  play: () => void,
  { immediate, clock = () => performance.now() }: { immediate: boolean; clock?: () => number },
): GestureTicker {
  let pending = false;
  let startedAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush(): void {
    if (!pending) return;
    pending = false;
    play();
  }

  function stopTimers(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function pump(): void {
    timer = null;
    if (clock() - startedAt >= CARRY_MS) return;
    flush();
    timer = setTimeout(pump, PUMP_MS);
  }

  return {
    begin() {
      stopTimers();
      startedAt = clock();
      timer = setTimeout(pump, PUMP_MS);
    },
    request() {
      if (immediate) play();
      else pending = true;
    },
    flush,
    end() {
      pending = false;
      stopTimers();
    },
  };
}
