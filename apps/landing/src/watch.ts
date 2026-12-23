// How far a pupil can travel inside its eye, in the drawing's own units.
const REACH = 3;

const watchers = [...document.querySelectorAll<SVGSVGElement>(".watcher")];

function lookAt(x: number, y: number): void {
  for (const monster of watchers) {
    const box = monster.getBoundingClientRect();
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    // Full reach at half the monster's own width away, a smaller turn when the cursor is closer.
    const pull = Math.min(1, Math.hypot(dx, dy) / (box.width / 2));
    const angle = Math.atan2(dy, dx);
    monster.style.setProperty("--look-x", `${(Math.cos(angle) * REACH * pull).toFixed(2)}px`);
    monster.style.setProperty("--look-y", `${(Math.sin(angle) * REACH * pull).toFixed(2)}px`);
    monster.classList.add("is-watching");
  }
}

// A finger has no resting place to look at, so on touch the monster keeps looking around by itself.
if (matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
  let queued = false;
  addEventListener(
    "pointermove",
    (event) => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        lookAt(event.clientX, event.clientY);
      });
    },
    { passive: true },
  );
}
