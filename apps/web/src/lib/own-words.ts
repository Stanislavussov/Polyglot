import { computed, ref } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { flushOutbox } from "../vue/outbox";

interface OwnWords {
  waiting: number;
  /** Nothing saved that could be reviewed: the games then bring ready-made words. */
  none: boolean;
}

const KEY = "web.games.ownWords";

function known(): OwnWords | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as OwnWords | null;
  } catch {
    return null;
  }
}

/** One line about the learner's own words for the games that play them; empty until it is known for the first time. */
export function useOwnWords() {
  const words = ref(known());
  const line = computed(() => {
    if (!words.value) return "";
    const { waiting, none } = words.value;
    if (waiting > 0) return t("web.games.own.due", { count: waiting });
    return t(none ? "web.games.own.starter" : "web.games.own.saved");
  });

  async function load(): Promise<void> {
    // Sent first: the words just played no longer wait.
    await flushOutbox();
    const next = await api.reviewNext([]).catch(() => null);
    if (!next) return;
    words.value = { waiting: next.dueCount, none: next.card === null };
    try {
      localStorage.setItem(KEY, JSON.stringify(words.value));
    } catch {
      // Storage off: the next visit waits for the server.
    }
  }

  return { line, load };
}
