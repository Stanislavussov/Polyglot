import { ref } from "vue";
import { createSidebar } from "../client/sidebar";
import { fieldsOf, useScreen } from "./use-screen";

export function useSidebar() {
  const sidebar = useScreen(createSidebar);
  const { collapsed } = fieldsOf(sidebar);
  const dragging = ref(false);

  // The inline script in BaseLayout sets both before the first paint; from then on they follow the learner.
  function paint(): void {
    const { width, collapsed } = sidebar.get();
    const root = document.documentElement;
    root.style.setProperty("--sidebar-w", `${width}px`);
    root.classList.toggle("sidebar-collapsed", collapsed);
  }
  sidebar.subscribe(paint);

  function startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging.value = true;
    const body = document.body.style;
    body.cursor = "col-resize";
    body.userSelect = "none";
    const onMove = (move: PointerEvent) => sidebar.drag(move.clientX);
    const onUp = () => {
      dragging.value = false;
      body.removeProperty("cursor");
      body.removeProperty("user-select");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return { collapsed, dragging, toggle: sidebar.toggle, startDrag };
}
