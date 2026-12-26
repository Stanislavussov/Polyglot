<template>
  <div class="card flex flex-col gap-5">
    <TalkTranscript :lines="lines" :show-mistakes="showMistakes" :waiting="waiting" aria-live="polite" />

    <!-- Pinned to the foot of the screen, over the phone's quick buttons: what the call is doing and the buttons stay
         in view however long the talk grows. At the end of the page it settles back in place under the last line. -->
    <div
      class="sticky bottom-[calc(var(--dock-h,0px)+0.5rem)] z-10 -mx-2 space-y-3 rounded-3xl bg-surface-overlay p-3 shadow-level2 sm:-mx-3 md:bottom-[calc(var(--dock-h,0px)+1rem)]"
    >
      <VoiceWave :level="level" :processing="false" :label="statusText" />

      <p v-if="failedText" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ failedText }}</p>

      <div class="flex flex-wrap items-center gap-3">
        <template v-if="phase === 'failed'">
          <button v-if="connected" type="button" class="btn-primary" @click="call.retry()">
            <RotateCcw class="size-4" aria-hidden="true" />{{ t("web.talk.retry") }}
          </button>
          <button v-else type="button" class="btn-primary" @click="emit('close')">{{ t("web.talk.back") }}</button>
        </template>
        <button
          v-else-if="pushToTalk"
          type="button"
          class="btn-primary select-none"
          :aria-pressed="phase === 'speaking'"
          :disabled="!canTalk"
          @pointerdown.prevent="call.holdStart()"
          @pointerup.prevent="call.holdEnd()"
          @pointercancel="call.holdEnd()"
          @pointerleave="call.holdEnd()"
        >
          <Mic class="size-4" aria-hidden="true" />{{ t("web.talk.holdToTalk") }}
        </button>
        <button v-else type="button" class="btn-primary" :disabled="!canFinish" @click="call.finishTurn()">
          <Check class="size-4" aria-hidden="true" />{{ t("web.talk.done") }}
        </button>
        <span class="hidden text-sm text-ink-muted sm:inline">{{ t(pushToTalk ? "web.talk.holdHint" : "web.talk.doneHint") }}</span>

        <label class="flex min-h-11 items-center gap-2 text-sm sm:ml-auto">
          <input v-model="pushToTalk" type="checkbox" role="switch" class="switch" />
          {{ t("web.talk.pushToTalk") }}
        </label>
        <button type="button" class="btn-secondary" :disabled="phase === 'ending'" @click="call.end()">
          <PhoneOff class="size-4" aria-hidden="true" />{{ t("web.talk.end") }}
        </button>
      </div>
      <p v-if="phase === 'ending'" role="status" class="text-sm text-ink-muted">{{ t("web.talk.reviewing") }}</p>
      <div v-if="phase === 'reviewFailed'" class="flex flex-wrap items-center gap-3">
        <p role="alert" class="min-w-0 flex-1 text-sm text-danger">{{ t("web.talk.reviewFailed") }}</p>
        <button type="button" class="btn-secondary" @click="emit('openHistory')">{{ t("web.talk.history") }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, Mic, PhoneOff, RotateCcw } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, watch } from "vue";
import { t } from "../vue/i18n";
import type { TalkDetail } from "../lib/talk-types";
import { type CallTiming, createTalkCall, shownPhase } from "../client/talk-call";
import { fieldsOf, useScreen } from "../vue/use-screen";
import TalkTranscript from "./TalkTranscript.vue";
import VoiceWave from "./VoiceWave.vue";

const props = defineProps<{
  timing: CallTiming;
  lang?: string;
  topic: string | null;
  tone: string | null;
  voice?: string;
  showMistakes: boolean;
}>();
const emit = defineEmits<{ review: [detail: TalkDetail]; close: []; openHistory: []; micDenied: [] }>();

const call = useScreen(createTalkCall, props.timing, (detail) => emit("review", detail));
const { phase, lines, pending, errorCode, connected } = fieldsOf(call);
const pushToTalk = computed({ get: () => call.get().pushToTalk, set: call.setPushToTalk });

// A part is sent at every short pause: switching to "sending" and back at each breath made the call jump about.
const shown = computed(() => shownPhase(call.get()));
const busy = computed(() => ["connecting", "sending", "ending"].includes(shown.value));
const canTalk = computed(() => ["listening", "thinking", "speaking", "tutor"].includes(phase.value));
const canFinish = computed(() => ["speaking", "thinking"].includes(shown.value));

const STATUS: Record<string, string> = {
  connecting: "web.talk.connecting",
  tutor: "web.talk.tutorSpeaking",
  listening: "web.talk.listening",
  speaking: "web.talk.listening",
  sending: "web.talk.sending",
  thinking: "web.talk.thinking",
  failed: "web.talk.paused",
  ending: "web.talk.reviewing",
  reviewFailed: "web.talk.ended",
};
const statusText = computed(() => {
  if (shown.value === "sending" && !pending.value) return t("web.talk.replying");
  return t(STATUS[shown.value] ?? "web.talk.listening");
});
// The wave is the learner's voice only: it lies flat while the tutor is thinking.
const level = () => (busy.value ? 0 : call.level());

// Shown from the first short pause, while the status line still says "listening": the learner sees that
// they were heard, and nothing tells them to stop.
const waiting = computed(() => ["connecting", "sending"].includes(phase.value));

// Every new line brings the foot of the talk into view: the call is followed hands-free.
function scrollToEnd(): void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: reduce ? "auto" : "smooth" });
}
watch(lines, () => void nextTick(scrollToEnd));

const failedText = computed(() => {
  if (phase.value !== "failed") return null;
  if (errorCode.value === "talk_limit") return t("web.talk.limitReached");
  if (errorCode.value === "no_language") return t("web.talk.noLanguage");
  return t("web.talk.failed");
});

// Space is "I'm done" — or, in push-to-talk, held to speak — unless the learner is typing or on a control.
function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName));
}
function onKeyDown(event: KeyboardEvent): void {
  if (event.code !== "Space" || event.repeat || typing(event.target)) return;
  event.preventDefault();
  if (pushToTalk.value) call.holdStart();
  else call.finishTurn();
}
function onKeyUp(event: KeyboardEvent): void {
  if (event.code !== "Space" || typing(event.target) || !pushToTalk.value) return;
  event.preventDefault();
  call.holdEnd();
}

onMounted(async () => {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  try {
    await call.start({
      topic: props.topic,
      tone: props.tone,
      ...(props.voice ? { voice: props.voice } : {}),
      ...(props.lang ? { lang: props.lang } : {}),
    });
  } catch {
    emit("micDenied");
  }
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("keyup", onKeyUp);
});
</script>
