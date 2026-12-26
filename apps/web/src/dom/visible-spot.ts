/** The space kept to the edges of what is visible, as `collision-padding` on every popover. */
const EDGE = 16;
const GAP = 8;

interface Span {
  top: number;
  height: number;
}

/** Where a tall popover starts: under its button, over it, or across it when neither side has the room. */
export function popoverTop(button: Span, visible: Span, height: number): number {
  const first = visible.top + EDGE;
  const last = Math.max(first, visible.top + visible.height - EDGE - height);
  const under = button.top + button.height + GAP;
  if (under <= last) return Math.max(under, first);
  const over = button.top - GAP - height;
  return over >= first ? Math.min(over, last) : last;
}

/**
 * Props that keep a tall PopoverContent in the visible part of the screen. An iPhone's keyboard covers the page
 * without resizing it, so a button at the bottom ends up behind the keyboard and takes an ordinary popover along.
 */
export function visibleSpot(button: () => HTMLElement | null | undefined, height: number) {
  return {
    side: "bottom",
    sideOffset: 0,
    sideFlip: false,
    collisionPadding: EDGE,
    // Every frame: the keyboard slides in without an event for each step.
    updatePositionStrategy: "always",
    reference: {
      getBoundingClientRect() {
        const { left, width, top, height: own } = button()?.getBoundingClientRect() ?? new DOMRect();
        const view = window.visualViewport;
        const visible = { top: view?.offsetTop ?? 0, height: view?.height ?? window.innerHeight };
        return new DOMRect(left, popoverTop({ top, height: own }, visible, height), width, 0);
      },
    },
  } as const;
}
