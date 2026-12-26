import { nextTick, onBeforeUnmount, onMounted, type Ref, watch } from "vue";

interface Pausable {
  get: () => { paused: boolean };
  pause: () => void;
}

/** Who leaves a stage by the keyboard leaves the game too; a paused one offers the way back in at once. */
export function useGamePause(stage: Ref<HTMLElement | null>, game: Pausable): void {
  // A tap on the picture focuses whatever around the stage can take focus (`<main>`): that is not leaving the game.
  const isOutside = (target: EventTarget | null): boolean =>
    target instanceof Element && !target.contains(stage.value) && !stage.value?.contains(target);
  // The menu stays in reach while playing.
  const onFocus = (event: FocusEvent): void => {
    if (isOutside(event.target)) game.pause();
  };
  watch(
    () => game.get().paused,
    async (paused) => {
      if (!paused) return;
      await nextTick();
      if (!isOutside(document.activeElement))
        stage.value?.querySelector<HTMLElement>("[data-resume]")?.focus({ preventScroll: true });
    },
  );
  onMounted(() => document.addEventListener("focusin", onFocus));
  onBeforeUnmount(() => document.removeEventListener("focusin", onFocus));
}
