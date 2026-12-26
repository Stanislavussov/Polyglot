import { computed, getCurrentScope, onScopeDispose, ref } from "vue";
import { api } from "./api";
import { haptic } from "./haptics";
import { type MentorLimit, mentorRefusal } from "./mentor-refusal";
import type { PaidFeatureEmits } from "./paid-features";
import type { PathSkill, Phrase, SceneLine, ScenePlayed, SceneTurn } from "./types";

interface Kept {
  of: string;
  lines: SceneLine[];
  aims: (string | null)[];
  hints: Phrase[];
  words: Phrase[];
  /** Done, and the page has not been told: the last answer came after the learner had left. */
  untold: boolean;
  mine?: number;
  left?: number[];
}

// One scene is kept, the last one played: enough for a reload or a look at another page.
const KEY = "web.path.scene";
/** What the server takes; the earliest lines drop out of a scene that runs longer. */
const MAX_LINES = 40;

function kept(of: string): Kept | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    return stored?.of === of ? stored : null;
  } catch {
    return null;
  }
}

/** Another one than before: played again, the scene asks for other words. */
function pick(count: number, but: number | null): number {
  const others = Array.from({ length: count }, (_, index) => index).filter((index) => index !== but);
  return others[Math.floor(Math.random() * others.length)] ?? 0;
}

/** A skill played as a scene. `onDone`: all three aims are done, told once for every time it is played, on the next visit if the learner has left by then. */
export function usePathScene(
  lang: string,
  skill: PathSkill,
  {
    onLocked,
    onDone,
  }: { onLocked: (...args: PaidFeatureEmits["locked"]) => void; onDone: (played: ScenePlayed) => void },
) {
  const of = `${lang}/${skill.id}`;
  const before = kept(of);
  const lines = ref<SceneLine[]>(before?.lines ?? []);
  const aims = ref<(string | null)[]>(before?.aims ?? skill.aims.map(() => null));
  const hints = ref<Phrase[]>(before?.hints ?? []);
  const words = ref<Phrase[]>(before?.words ?? []);
  const things = skill.shelf?.things.length ?? 0;
  const all = (): number[] => Array.from({ length: things }, (_, index) => index);
  /** The learner's own thing on the shelf, by number; null: there is no shelf, or the scene was begun before there was one. */
  const mine = ref<number | null>(before ? (before.mine ?? null) : things > 0 ? pick(things, null) : null);
  const left = ref<number[]>(before?.left ?? all());
  let untold = before?.untold ?? false;
  let gone = false;
  if (getCurrentScope()) onScopeDispose(() => (gone = true));
  const busy = ref(false);
  const limit = ref<MentorLimit | null>(null);
  const errorText = ref<string | null>(null);
  const done = computed(() => aims.value.every((aim) => aim !== null));

  function keep(): void {
    try {
      const now: Kept = {
        of,
        lines: lines.value,
        aims: aims.value,
        hints: hints.value,
        words: words.value,
        untold,
        mine: mine.value ?? undefined,
        left: left.value,
      };
      localStorage.setItem(KEY, JSON.stringify(now));
    } catch {
      // Storage off: the scene lives as long as the page.
    }
  }

  function tell(): void {
    if (!untold || gone) return;
    untold = false;
    keep();
    onDone({
      said: aims.value.map((aim) => aim ?? ""),
      better: lines.value.flatMap(({ better }) => better ?? []),
      lines: lines.value.slice(-MAX_LINES),
    });
  }

  function take(turn: SceneTurn): void {
    // An aim once done stays done: the model reads the scene anew each time and may change its mind.
    const got = turn.aims.flatMap((aim, index) => (aim !== null && aims.value[index] === null ? [index] : []));
    aims.value = aims.value.map((aim, index) => aim ?? turn.aims[index] ?? null);
    lines.value = [
      ...lines.value.map((line, index) =>
        index === lines.value.length - 1 && line.role === "user" ? { ...line, better: turn.better, got } : line,
      ),
      { role: "assistant", content: turn.reply, meaning: turn.meaning },
    ];
    hints.value = turn.hints;
    left.value = turn.left ?? left.value;
    const known = new Set(words.value.map(({ text }) => text));
    words.value = [...words.value, ...turn.words.filter(({ text }) => !known.has(text))];
    keep();
  }

  async function ask(failed: string): Promise<boolean> {
    busy.value = true;
    limit.value = null;
    errorText.value = null;
    const played = done.value;
    try {
      const said = lines.value.slice(-MAX_LINES).map(({ role, content }) => ({ role, content }));
      const earlier = aims.value.map((aim) => aim !== null);
      take(
        await api.pathScene({
          lang,
          skill: skill.id,
          lines: said,
          done: earlier,
          ...(mine.value !== null && { mine: mine.value }),
        }),
      );
      haptic("success");
      if (!played && done.value) {
        untold = true;
        keep();
      }
      tell();
      return true;
    } catch (err) {
      haptic("error");
      const refusal = mentorRefusal(err, failed);
      if (refusal.locked) onLocked(refusal.locked);
      limit.value = refusal.limit;
      errorText.value = refusal.text;
      return false;
    } finally {
      busy.value = false;
    }
  }

  /** The other person speaks first. What was played before stays if they do not. */
  async function begin(): Promise<boolean> {
    const earlier = [lines.value, aims.value, hints.value, words.value, mine.value, left.value] as const;
    if (things > 0 && (lines.value.length > 0 || mine.value === null)) mine.value = pick(things, mine.value);
    left.value = all();
    lines.value = [];
    aims.value = skill.aims.map(() => null);
    hints.value = [];
    words.value = [];
    if (await ask("web.common.error")) return true;
    [lines.value, aims.value, hints.value, words.value, mine.value, left.value] = earlier;
    return false;
  }

  /** The line shows at once; false: it did not get through and is taken back, so the box keeps it. */
  async function say(text: string): Promise<boolean> {
    const content = text.trim();
    if (!content || busy.value) return false;
    haptic("tap");
    const earlier = lines.value;
    lines.value = [...earlier, { role: "user", content }];
    if (await ask("web.path.scene.error")) return true;
    lines.value = earlier;
    return false;
  }

  return { lines, aims, hints, words, mine, left, busy, limit, errorText, done, begin, say, tell };
}
