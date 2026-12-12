import { onBeforeUnmount, type Ref, watch } from "vue";

export interface ScrollBox {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export interface TouchMove {
  dx: number;
  dy: number;
  fingers: number;
}

/** `dy > 0` is the finger moving down, which scrolls the content back up. */
export function canScrollBy(box: ScrollBox, dy: number): boolean {
  // iOS reports scrollTop past either edge during its bounce: that counts as being at the edge.
  if (dy > 0) return box.scrollTop > 0;
  // Phones scroll in fractional pixels and may stop a hair short of the end.
  return box.scrollTop + box.clientHeight < box.scrollHeight - 1;
}

/** `scrollers` run from the touched element outwards: the innermost one with room takes the move. */
export function touchMoveBlocked(scrollers: ScrollBox[], move: TouchMove): boolean {
  if (move.fingers > 1 || move.dy === 0 || Math.abs(move.dx) > Math.abs(move.dy)) return false;
  return !scrollers.some((box) => canScrollBy(box, move.dy));
}

function scrollersFrom(target: EventTarget | null): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight) continue;
    const { overflowY } = getComputedStyle(el);
    if (overflowY === "auto" || overflowY === "scroll") found.push(el);
  }
  return found;
}

/**
 * While `open`, a vertical drag moves only a list inside the modal, never the page behind it.
 * reka-ui locks the page with `overflow: hidden` and, on iOS, lets any touch inside a scrollable block
 * through — so at the block's edge iOS hands the scroll on to the page and it slides under the sheet.
 */
export function useTouchScrollLock(open: Ref<boolean>): void {
  // Measured step by step, not from the first touch: a finger that turns back mid-gesture scrolls the other way.
  let last = { x: 0, y: 0 };
  const onStart = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (touch) last = { x: touch.clientX, y: touch.clientY };
  };
  const onMove = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!touch) return;
    const move = { dx: touch.clientX - last.x, dy: touch.clientY - last.y, fingers: event.touches.length };
    last = { x: touch.clientX, y: touch.clientY };
    if (event.cancelable && touchMoveBlocked(scrollersFrom(event.target), move)) event.preventDefault();
  };
  const stop = (): void => {
    document.removeEventListener("touchstart", onStart);
    document.removeEventListener("touchmove", onMove);
  };
  watch(
    open,
    (isOpen) => {
      stop();
      if (!isOpen) return;
      document.addEventListener("touchstart", onStart, { passive: true });
      document.addEventListener("touchmove", onMove, { passive: false });
    },
    { immediate: true },
  );
  onBeforeUnmount(stop);
}
