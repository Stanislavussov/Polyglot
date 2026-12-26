import { computed, getCurrentScope, onScopeDispose, ref } from "vue";
import { api } from "./api";
import { haptic } from "./haptics";
import { type MentorLimit, mentorRefusal } from "./mentor-refusal";
import type { PaidFeatureEmits } from "./paid-features";
import { pressed } from "./scene-game";
import type { PathSkill, Phrase, SceneLine, ScenePlayed, SceneTurn } from "./types";

interface Kept {
  of: string;
  lines: SceneLine[];
  aims: (string | null)[];
  hints: Phrase[];
  words: Phrase[];
  /** Done, and the page has not been told: the last answer came after the learner had left. */
  untold: boolean;
  secret?: number;
  marks?: number[];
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
  const secrets = skill.game?.secrets ?? 0;
  /** What the other person knows; null: there is no riddle, or the scene was begun before there was one. */
  const secret = ref<number | null>(before ? (before.secret ?? null) : secrets > 0 ? pick(secrets, null) : null);
  /** What is marked on the board. */
  const marks = ref<number[]>(before?.marks ?? []);
  /** Every answer given and still not over: each was wrong. */
  const tried = computed(() => (done.value ? [] : lines.value.flatMap(({ answer }) => answer ?? [])));
  let untold = before?.untold ?? false;
  let gone = false;
  if (getCurrentScope()) onScopeDispose(() => (gone = true));
  const busy = ref(false);
  const limit = ref<MentorLimit | null>(null);
  const errorText = ref<string | null>(null);
  /** With a riddle the last aim ends it: once it is solved, there is nothing left to ask. */
  const done = computed(() =>
    secret.value === null ? aims.value.every((aim) => aim !== null) : aims.value.at(-1) !== null,
  );

  function keep(): void {
    try {
      const now: Kept = {
        of,
        lines: lines.value,
        aims: aims.value,
        hints: hints.value,
        words: words.value,
        untold,
        secret: secret.value ?? undefined,
        marks: marks.value,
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
      lines: spoken(),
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
    const known = new Set(words.value.map(({ text }) => text));
    words.value = [...words.value, ...turn.words.filter(({ text }) => !known.has(text))];
    keep();
  }

  const spoken = (): SceneLine[] => lines.value.filter(({ answer }) => answer === undefined).slice(-MAX_LINES);

  async function ask(failed: string, answer?: number): Promise<boolean> {
    busy.value = true;
    limit.value = null;
    errorText.value = null;
    const played = done.value;
    try {
      const said = spoken().map(({ role, content }) => ({ role, content }));
      const earlier = aims.value.map((aim) => aim !== null);
      take(
        await api.pathScene({
          lang,
          skill: skill.id,
          lines: said,
          done: earlier,
          ...(secret.value !== null && { secret: secret.value, answer }),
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
    const earlier = [lines.value, aims.value, hints.value, words.value, secret.value, marks.value] as const;
    if (secrets > 0 && (lines.value.length > 0 || secret.value === null)) secret.value = pick(secrets, secret.value);
    marks.value = [];
    lines.value = [];
    aims.value = skill.aims.map(() => null);
    hints.value = [];
    words.value = [];
    if (await ask("web.common.error")) return true;
    [lines.value, aims.value, hints.value, words.value, secret.value, marks.value] = earlier;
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

  function press(index: number): void {
    if (!skill.game) return;
    haptic("tap");
    marks.value = pressed(skill.game, marks.value, index);
    keep();
  }

  async function give(answer: number): Promise<boolean> {
    if (busy.value) return false;
    const earlier = lines.value;
    lines.value = [...earlier, { role: "user", content: "", answer }];
    if (await ask("web.path.scene.error", answer)) return true;
    lines.value = earlier;
    return false;
  }

  return {
    lines,
    aims,
    hints,
    words,
    marks,
    tried,
    secret,
    press,
    give,
    busy,
    limit,
    errorText,
    done,
    begin,
    say,
    tell,
  };
}
