import { nextTick, onBeforeUnmount, onMounted, type Ref, ref } from "vue";

interface Pausable {
  /** False when there is nothing to pause. */
  pause(): boolean;
  resume(): void;
}

/** The pause of a game drawn in a stage: by its button, and by itself when nobody watches. */
export function useGamePause(stage: Ref<HTMLElement | null>, game: () => Pausable | null) {
  const paused = ref(false);
  // A tap on the picture focuses whatever around the stage can take focus (`<main>`): that is not leaving the game.
  const isOutside = (target: EventTarget | null): boolean =>
    target instanceof Element && !target.contains(stage.value) && !stage.value?.contains(target);

  function pause(): void {
    if (!game()?.pause()) return;
    paused.value = true;
    void nextTick(() => {
      if (!isOutside(document.activeElement))
        stage.value?.querySelector<HTMLElement>("[data-resume]")?.focus({ preventScroll: true });
    });
  }

  function resume(): void {
    paused.value = false;
    game()?.resume();
  }

  // Nobody watches a game in a hidden tab, or behind the menu that stays in reach while playing.
  const onHidden = (): void => {
    if (document.hidden) pause();
  };
  const onFocus = (event: FocusEvent): void => {
    if (isOutside(event.target)) pause();
  };
  onMounted(() => {
    document.addEventListener("visibilitychange", onHidden);
    document.addEventListener("focusin", onFocus);
  });
  onBeforeUnmount(() => {
    document.removeEventListener("visibilitychange", onHidden);
    document.removeEventListener("focusin", onFocus);
  });
  return { paused, pause, resume };
}
