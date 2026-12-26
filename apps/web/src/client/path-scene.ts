import type { PathSkill, Phrase, SceneTurn } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import { type MentorLimit, mentorRefusal } from "./mentor-refusal";
import type { Offers } from "./offers";
import type { DeviceStorage, Haptics } from "./ports";
import { createSaves, type Saves } from "./saves";
import { createStore, type Store } from "./store";

export interface SceneLine {
  role: "user" | "assistant";
  content: string;
  /** Of the other person's line: its translation. */
  meaning?: string;
  /** Of the learner's line: what to say better in it, and the aims it got done, by number. */
  better?: SceneTurn["better"];
  got?: number[];
}

interface Played {
  lines: SceneLine[];
  aims: (string | null)[];
  hints: Phrase[];
  words: Phrase[];
}
interface Kept extends Played {
  of: string;
  /** Done, and the page has not been told: the last answer came after the learner had left. */
  untold: boolean;
}

export interface PathSceneState extends Played {
  busy: boolean;
  limit: MentorLimit | null;
  errorText: string | null;
  answer: string;
  /** The lines whose translation is open. */
  translated: ReadonlySet<number>;
}

export interface PathScene extends Store<PathSceneState> {
  saves: Saves;
  /** Told of a scene that was finished without the learner. */
  tell: () => void;
  stop: () => void;
  /** The other person speaks first. What was played before stays if they do not. */
  begin: () => Promise<boolean>;
  write: (answer: string) => void;
  /** The line shows at once; false: it did not get through and is taken back into the box. */
  say: () => Promise<boolean>;
  translate: (line: number) => void;
  saveWord: (word: string) => void;
}

// One scene is kept, the last one played: enough for a reload or a look at another page.
const KEY = "web.path.scene";
/** What the server takes; the earliest lines drop out of a scene that runs longer. */
const MAX_LINES = 40;

export const isSceneDone = ({ aims }: Pick<PathSceneState, "aims">) => aims.every((aim) => aim !== null);
export const isSceneBegun = (state: PathSceneState) => state.lines.length > 0 || (state.busy && !isSceneDone(state));

/** A skill played as a scene. `onDone`: all three aims are done, told once for every time it is played, on the next visit if the learner has left by then. */
export function createPathScene(
  ports: {
    api: Pick<Api, "pathScene" | "savePathWord">;
    haptics: Haptics;
    language: Pick<Language, "t">;
    offers: Pick<Offers, "show">;
    storage: DeviceStorage;
  },
  { lang, skill, onDone }: { lang: string; skill: PathSkill; onDone: () => void },
): PathScene {
  const { api, haptics, language, offers, storage } = ports;
  const of = `${lang}/${skill.id}`;
  const fresh = (): Played => ({ lines: [], aims: skill.aims.map(() => null), hints: [], words: [] });

  function kept(): Kept | null {
    try {
      const stored = JSON.parse(storage.get(KEY) ?? "null") as Kept | null;
      return stored?.of === of ? stored : null;
    } catch {
      return null;
    }
  }
  const before = kept();
  const { get, set, subscribe } = createStore<PathSceneState>({
    ...fresh(),
    ...(before && { lines: before.lines, aims: before.aims, hints: before.hints, words: before.words }),
    busy: false,
    limit: null,
    errorText: null,
    answer: "",
    translated: new Set(),
  });
  const saves = createSaves({}, { atOnce: true });
  let untold = before?.untold ?? false;
  let gone = false;

  const played = (): Played => {
    const { lines, aims, hints, words } = get();
    return { lines, aims, hints, words };
  };
  function keep(): void {
    const now: Kept = { of, ...played(), untold };
    storage.set(KEY, JSON.stringify(now));
  }

  function tell(): void {
    if (!untold || gone) return;
    untold = false;
    keep();
    onDone();
  }

  function take(turn: SceneTurn): void {
    const { lines, aims, words } = get();
    // An aim once done stays done: the model reads the scene anew each time and may change its mind.
    const got = turn.aims.flatMap((aim, index) => (aim !== null && aims[index] === null ? [index] : []));
    const known = new Set(words.map(({ text }) => text));
    set({
      aims: aims.map((aim, index) => aim ?? turn.aims[index] ?? null),
      lines: [
        ...lines.map((line, index) =>
          index === lines.length - 1 && line.role === "user" ? { ...line, better: turn.better, got } : line,
        ),
        { role: "assistant", content: turn.reply, meaning: turn.meaning },
      ],
      hints: turn.hints,
      words: [...words, ...turn.words.filter(({ text }) => !known.has(text))],
    });
    keep();
  }

  async function ask(failed: string): Promise<boolean> {
    set({ busy: true, limit: null, errorText: null });
    const wasDone = isSceneDone(get());
    try {
      const { lines, aims } = get();
      const said = lines.slice(-MAX_LINES).map(({ role, content }) => ({ role, content }));
      take(await api.pathScene({ lang, skill: skill.id, lines: said, done: aims.map((aim) => aim !== null) }));
      haptics.play("success");
      if (!wasDone && isSceneDone(get())) {
        untold = true;
        keep();
      }
      tell();
      return true;
    } catch (error) {
      haptics.play("error");
      const refusal = mentorRefusal(language.t, error, failed);
      if (refusal.locked) offers.show(refusal.locked);
      set({ limit: refusal.limit, errorText: refusal.text });
      return false;
    } finally {
      set({ busy: false });
    }
  }

  return {
    get,
    subscribe,
    saves,
    tell,
    stop: () => {
      gone = true;
    },
    async begin() {
      const earlier = played();
      set({ ...fresh(), answer: "", translated: new Set() });
      if (await ask("web.common.error")) return true;
      set(earlier);
      return false;
    },
    write: (answer) => set({ answer }),
    async say() {
      const { answer, busy, lines } = get();
      const content = answer.trim();
      if (!content || busy) return false;
      set({ answer: "" });
      haptics.play("tap");
      set({ lines: [...lines, { role: "user", content }] });
      if (await ask("web.path.scene.error")) return true;
      set({ lines, answer: get().answer || answer });
      return false;
    },
    translate: (line) => set({ translated: new Set([...get().translated, line]) }),
    saveWord: (word) => void saves.save(word, () => api.savePathWord(lang, word)),
  };
}
