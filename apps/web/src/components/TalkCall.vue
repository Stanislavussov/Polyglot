<template>
  <div class="card flex flex-col gap-5">
    <TalkTranscript :lines="call.lines.value" :show-mistakes="showMistakes" :waiting="waiting" aria-live="polite" />

    <!-- Pinned to the foot of the screen, over the phone's quick buttons: what the call is doing and the buttons stay
         in view however long the talk grows. At the end of the page it settles back in place under the last line. -->
    <div
      class="sticky bottom-[calc(var(--dock-h,0px)+0.5rem)] z-10 -mx-2 space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-card sm:-mx-3 md:bottom-4"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <VoiceWave class="min-w-0 flex-1" :level="call.level" :processing="busy" :label="statusText" />
        <p v-if="minutesText" class="shrink-0 text-sm text-ink-muted">{{ minutesText }}</p>
      </div>

      <p v-if="failedText" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ failedText }}</p>

      <div class="flex flex-wrap items-center gap-3">
        <template v-if="call.phase.value === 'failed'">
          <button v-if="call.connected.value" type="button" class="btn-primary" @click="call.retry()">
            <RotateCcw class="size-4" aria-hidden="true" />{{ t("web.talk.retry") }}
          </button>
          <button v-else type="button" class="btn-primary" @click="emit('close')">{{ t("web.talk.back") }}</button>
        </template>
        <button
          v-else-if="call.pushToTalk.value"
          type="button"
          class="btn-primary select-none"
          :aria-pressed="call.phase.value === 'speaking'"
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
        <span class="hidden text-sm text-ink-muted sm:inline">{{ t(call.pushToTalk.value ? "web.talk.holdHint" : "web.talk.doneHint") }}</span>

        <label class="flex min-h-11 items-center gap-2 text-sm sm:ml-auto">
          <input v-model="call.pushToTalk.value" type="checkbox" class="size-5 accent-primary" />
          {{ t("web.talk.pushToTalk") }}
        </label>
        <button type="button" class="btn-secondary" :disabled="call.phase.value === 'ending'" @click="call.end()">
          <PhoneOff class="size-4" aria-hidden="true" />{{ t("web.talk.end") }}
        </button>
      </div>
      <p v-if="call.phase.value === 'ending'" role="status" class="text-sm text-ink-muted">{{ t("web.talk.reviewing") }}</p>
      <div v-if="call.phase.value === 'reviewFailed'" class="flex flex-wrap items-center gap-3">
        <p role="alert" class="min-w-0 flex-1 text-sm text-danger">{{ t("web.talk.reviewFailed") }}</p>
        <button type="button" class="btn-secondary" @click="emit('openHistory')">{{ t("web.talk.history") }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, Mic, PhoneOff, RotateCcw } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, watch } from "vue";
import { t } from "../lib/i18n";
import type { TalkDetail } from "../lib/talk-api";
import type { TalkWait } from "../lib/talk-transcript";
import { type CallTiming, useTalkCall } from "../lib/use-talk-call";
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

const call = useTalkCall(props.timing, (detail) => emit("review", detail));

const busy = computed(() => ["connecting", "sending", "ending"].includes(call.phase.value));
const canTalk = computed(() => ["listening", "thinking", "speaking", "tutor"].includes(call.phase.value));
const canFinish = computed(() => call.phase.value === "speaking" || call.phase.value === "thinking");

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
const statusText = computed(() => t(STATUS[call.phase.value] ?? "web.talk.listening"));

// The wait is drawn as the next line of the talk: first the learner's words on their way, then the tutor thinking.
const waiting = computed<TalkWait | null>(() => {
  const phase = call.phase.value;
  if (phase === "connecting") return { who: "assistant", label: t("web.talk.connecting") };
  if (phase !== "sending") return null;
  return call.pending.value
    ? { who: "user", label: t("web.talk.sending") }
    : { who: "assistant", label: t("web.talk.replying") };
});

// Every new line, and every new wait, brings the foot of the talk into view: the call is followed hands-free.
function scrollToEnd(): void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: reduce ? "auto" : "smooth" });
}
watch([() => call.lines.value, waiting], () => void nextTick(scrollToEnd));

const minutesText = computed(() => {
  const left = call.remainingSec.value;
  return left === null ? null : t("web.talk.minutesLeft", { minutes: Math.max(0, Math.ceil(left / 60)) });
});

const failedText = computed(() => {
  if (call.phase.value !== "failed") return null;
  if (call.errorCode.value === "talk_limit") return t("web.talk.limitReached");
  if (call.errorCode.value === "no_language") return t("web.talk.noLanguage");
  return t("web.talk.failed");
});

// Space is "I'm done" — or, in push-to-talk, held to speak — unless the learner is typing or on a control.
function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName));
}
function onKeyDown(event: KeyboardEvent): void {
  if (event.code !== "Space" || event.repeat || typing(event.target)) return;
  event.preventDefault();
  if (call.pushToTalk.value) call.holdStart();
  else call.finishTurn();
}
function onKeyUp(event: KeyboardEvent): void {
  if (event.code !== "Space" || typing(event.target) || !call.pushToTalk.value) return;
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
