import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import type { RunHud, RunMove } from "../lib/phrase-run/hud";
import type { DrawnRun, GameStages, RunOptions, Surface } from "./game-ports";
import type { OwnMonster } from "./own-monster";
import type { Look, Presence } from "./ports";
import type { OwnStore, Store } from "./store";

export interface FieldState {
  /** Null until the run is drawn. */
  hud: RunHud | null;
  paused: boolean;
}

export interface RunFieldPorts {
  gameStages: Pick<GameStages, "run">;
  look: Pick<Look, "deviceIsCalm">;
  ownMonster: Pick<OwnMonster, "get">;
  presence: Pick<Presence, "here" | "follow">;
}

/** A run on the screen: where it is drawn, how it is steered, and when it stands still. */
export interface RunField {
  /** The place to draw the begun run on. Resolves once it runs; `putAway` when the place is gone. */
  draw: (surface: Surface) => Promise<void>;
  putAway: () => void;
  move: (move: RunMove) => void;
  /** A word was pointed at. The second time says that the choice is made: no need to wait for the gate. */
  choose: (lane: number) => void;
  hint: () => void;
  pause: () => void;
  resume: () => void;
}

/** What whoever shows a run needs of it. */
export interface StagedRun extends RunField, Store<FieldState> {
  /** The language the meaning of a phrase is given in. */
  hintLang: () => string;
  soundOn: () => boolean;
  turnSound: (on: boolean) => void;
  /** Left in the bag. */
  hints: () => number;
  /** Absent where a way out stands around it already. */
  leave?: () => void;
}

export function createRunField(
  { gameStages, look, ownMonster, presence }: RunFieldPorts,
  { get, set }: OwnStore<FieldState>,
  run: {
    /** What the begun run was dealt, whatever is changed on the way; null: none is begun. */
    dealt: () => Omit<RunOptions, "monster" | "still"> | null;
    onDrawn?: () => void;
    onFailed: () => void;
  },
): RunField & { stop: () => void } {
  let drawn: DrawnRun | null = null;
  // Raised when the place to draw on is gone: a run still loading for it must not begin.
  let place = 0;

  function pause(): void {
    if (drawn?.pause()) set({ paused: true });
  }
  // Nobody watches a run in a hidden tab.
  const leavePresence = presence.follow((here) => {
    if (!here) pause();
  });

  function putAway(): void {
    place += 1;
    drawn?.dispose();
    drawn = null;
    set({ hud: null, paused: false });
  }

  return {
    async draw(surface) {
      const dealt = run.dealt();
      if (!dealt) return;
      const mine = place;
      const isGone = () => mine !== place;
      try {
        const started = await gameStages.run(surface, {
          ...dealt,
          monster: ownMonster.get().monster ?? DEFAULT_MONSTER,
          still: look.deviceIsCalm(),
          onHud(hud) {
            dealt.onHud(hud);
            set({ hud });
          },
        });
        // Left while the game was loading.
        if (isGone()) return started.dispose();
        drawn = started;
      } catch {
        if (!isGone()) run.onFailed();
        return;
      }
      run.onDrawn?.();
      if (!presence.here()) pause();
    },
    putAway,
    move: (move) => drawn?.move(move),
    choose(lane) {
      if (get().hud?.lane === lane) drawn?.move("jump");
      else drawn?.steer(lane);
    },
    hint: () => drawn?.hint(),
    pause,
    resume() {
      set({ paused: false });
      drawn?.resume();
    },
    stop() {
      leavePresence();
      putAway();
    },
  };
}
