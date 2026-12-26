import type { Meme, MemeAnswer, MemeWord } from "@polyglot/core/meme-talk";
import { computed, ref, shallowRef } from "vue";
import { ApiError } from "./api";
import { learnApi } from "./learn-api";
import { loadPart } from "./load-part";
import { loadMemeMeanings, type MemeMeaning, type MemeMeanings, meaningOf } from "./meme-meanings";
import { dealMemes, loadSeenMemes, markMemeSeen } from "./memes";
import { practiceStep } from "./practice-log";
import { settings } from "./settings-store";

/** One visit to "English in memes": a few pictures, each described once and then answered with help, or just explained. */
export function useMemeTalk() {
  const round = shallowRef<readonly Meme[]>([]);
  const index = ref(0);
  const text = ref("");
  /** What was sent: it stays beside its review. */
  const told = ref("");
  const answer = shallowRef<MemeAnswer | null>(null);
  /** Asked for instead of describing. */
  const meaning = shallowRef<MemeMeaning | null>(null);
  const words = shallowRef<readonly MemeWord[]>([]);
  const busy = ref(false);
  const failed = ref(false);
  const dealFailed = ref(false);
  const limit = shallowRef<{ resetAt?: string } | null>(null);
  /** An answer about a meme already left must not land on the next one. */
  let turn = 0;
  let meanings: MemeMeanings = {};

  const meme = computed(() => round.value[index.value]);
  const review = computed(() => (answer.value && "natural" in answer.value ? answer.value : null));

  function show(at: number): void {
    turn++;
    index.value = at;
    text.value = "";
    told.value = "";
    answer.value = null;
    meaning.value = null;
    busy.value = false;
    failed.value = false;
  }

  async function deal(): Promise<void> {
    dealFailed.value = false;
    try {
      const [{ MEMES }, explained] = await Promise.all([
        loadPart("memes", () => import("@polyglot/core/memes")),
        loadMemeMeanings(settings.value?.interfaceLang ?? "en"),
      ]);
      meanings = explained;
      round.value = dealMemes(MEMES, loadSeenMemes(), Math.random);
      words.value = [];
      show(0);
      practiceStep("memes", "started");
    } catch {
      dealFailed.value = true;
    }
  }

  async function tell(): Promise<void> {
    const current = meme.value;
    const description = text.value.trim();
    if (!current || busy.value || review.value || !description) return;
    const asked = turn;
    busy.value = true;
    failed.value = false;
    limit.value = null;
    answer.value = null;
    try {
      const said = await learnApi.describeMeme(current.id, description);
      if (asked !== turn) return;
      answer.value = said;
      if ("natural" in said) {
        told.value = description;
        text.value = "";
        words.value = [
          ...words.value,
          ...said.words.filter((word) => words.value.every((one) => one.text !== word.text)),
        ];
        markMemeSeen(current.id);
      }
    } catch (error) {
      if (asked !== turn) return;
      if (error instanceof ApiError && error.code === "limit") limit.value = { resetAt: error.body.resetAt };
      else failed.value = true;
    } finally {
      if (asked === turn) busy.value = false;
    }
  }

  function explain(): void {
    if (!meme.value || busy.value || review.value) return;
    meaning.value = meaningOf(meme.value, meanings);
    markMemeSeen(meme.value.id);
  }

  function next(): void {
    show(index.value + 1);
    if (!meme.value) practiceStep("memes", "finished");
  }

  return {
    answer,
    busy,
    deal,
    dealFailed,
    explain,
    failed,
    index,
    limit,
    meaning,
    meme,
    next,
    review,
    round,
    tell,
    text,
    told,
    words,
  };
}
