import { computed, ref } from "vue";
import { haptic } from "../platform/haptics";
import { learnApi } from "../platform/learn-api";
import type { PaidFeatureEmits } from "../vue/paid-features";
import { practiceStep } from "../vue/practice-log";
import { MAX_MENTOR_QUESTION, type MentorLimit, mentorRefusal } from "./mentor-refusal";
import { forgetThread, loadThreads, type MentorThread, newThread, saveThread } from "./mentor-threads";

// The bot's mentor window; the server trims to it too, this keeps the request small.
const MAX_WINDOW = 20;

export function useMentorChat(onLocked: (...args: PaidFeatureEmits["locked"]) => void) {
  const threads = ref<MentorThread[]>(loadThreads());
  const current = ref<MentorThread>(newThread(""));
  const busy = ref(false);
  const limit = ref<MentorLimit | null>(null);
  const errorText = ref<string | null>(null);
  const earlier = computed(() => threads.value.filter((thread) => thread.id !== current.value.id));

  function resetNotices(): void {
    limit.value = null;
    errorText.value = null;
  }

  function startNew(): void {
    current.value = newThread("");
    resetNotices();
  }

  function resume(thread: MentorThread): void {
    current.value = { ...thread, turns: [...thread.turns] };
    resetNotices();
  }

  function forget(thread: MentorThread): void {
    threads.value = forgetThread(threads.value, thread.id);
  }

  /** True when the mentor answered, so the caller can clear its box. */
  async function ask(question: string): Promise<boolean> {
    const text = question.trim();
    if (!text || busy.value) return false;
    resetNotices();
    busy.value = true;
    haptic("tap");
    const thread = current.value.turns.length === 0 ? { ...newThread(text), id: current.value.id } : current.value;
    const first = thread.turns.length === 0;
    if (first) practiceStep("mentor", "started");
    try {
      const { answer } = await learnApi.mentorChat(text, thread.turns.slice(-MAX_WINDOW));
      const turns = [
        ...thread.turns,
        { role: "user" as const, content: text },
        { role: "assistant" as const, content: answer },
      ];
      current.value = { ...thread, turns, updatedAt: Date.now() };
      threads.value = saveThread(threads.value, current.value);
      if (first) practiceStep("mentor", "finished");
      haptic("success");
      return true;
    } catch (err) {
      haptic("error");
      const refusal = mentorRefusal(err, "web.learn.mentor.error");
      if (refusal.locked) onLocked(refusal.locked);
      limit.value = refusal.limit;
      errorText.value = refusal.text;
      return false;
    } finally {
      busy.value = false;
    }
  }

  return { threads, current, earlier, busy, limit, errorText, ask, startNew, resume, forget, resetNotices };
}
