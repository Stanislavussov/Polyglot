/** What a menu action opened, shown and focused — after the menu's close, which otherwise takes focus (and the page)
 *  back to its trigger. */
export function bringIntoView(id: string, block: ScrollLogicalPosition): void {
  window.setTimeout(() => {
    const target = document.getElementById(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block });
    // A fold takes focus on its summary, the part a keyboard can reach.
    const focusable = target instanceof HTMLDetailsElement ? target.querySelector("summary") : target;
    focusable?.focus({ preventScroll: true });
  }, 150);
}
