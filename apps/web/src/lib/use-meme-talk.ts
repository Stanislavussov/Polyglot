import type { Meme, MemeAnswer, MemeWord } from "@polyglot/core/meme-talk";
import { computed, ref, shallowRef } from "vue";
import { learnApi } from "../platform/learn-api";
import { loadPart } from "../platform/load-part";
import { practiceStep } from "../vue/practice-log";
import { ApiError } from "./api-error";
import { dealMemes, loadSeenMemes, markMemeSeen } from "./memes";

/** One visit to "English in memes": a few pictures, each described once and then answered with help. */
export function useMemeTalk() {
  const round = shallowRef<readonly Meme[]>([]);
  const index = ref(0);
  const text = ref("");
  /** What was sent: it stays beside its review. */
  const told = ref("");
  const answer = shallowRef<MemeAnswer | null>(null);
  const words = shallowRef<readonly MemeWord[]>([]);
  const busy = ref(false);
  const failed = ref(false);
  const dealFailed = ref(false);
  const limit = shallowRef<{ resetAt?: string } | null>(null);
  /** An answer about a meme already left must not land on the next one. */
  let turn = 0;

  const meme = computed(() => round.value[index.value]);
  const review = computed(() => (answer.value && "natural" in answer.value ? answer.value : null));

  function show(at: number): void {
    turn++;
    index.value = at;
    text.value = "";
    told.value = "";
    answer.value = null;
    busy.value = false;
    failed.value = false;
  }

  async function deal(): Promise<void> {
    dealFailed.value = false;
    try {
      const { MEMES } = await loadPart("memes", () => import("@polyglot/core/memes"));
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

  function next(): void {
    // Skipped ones count as seen too, or the same picture would open every round.
    if (meme.value) markMemeSeen(meme.value.id);
    show(index.value + 1);
    if (!meme.value) practiceStep("memes", "finished");
  }

  return { answer, busy, deal, dealFailed, failed, index, limit, meme, next, review, round, tell, text, told, words };
}
