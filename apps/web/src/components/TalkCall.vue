<template>
  <div class="card space-y-5">
    <div class="flex flex-wrap items-center gap-3">
      <VoiceWave class="min-w-0 flex-1" :level="call.level" :processing="busy" :label="statusText" />
      <p v-if="minutesText" class="shrink-0 text-sm text-ink-muted">{{ minutesText }}</p>
    </div>

    <p v-if="failedText" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ failedText }}</p>

    <TalkTranscript
      :lines="call.lines.value"
      :show-mistakes="showMistakes"
      :pending="call.pending.value"
      :tutor-typing="tutorTyping"
      aria-live="polite"
    />

    <div class="flex flex-wrap items-center gap-3 border-t border-line pt-4">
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
</template>

<script setup lang="ts">
import { Check, Mic, PhoneOff, RotateCcw } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted } from "vue";
import { t } from "../lib/i18n";
import type { TalkDetail } from "../lib/talk-api";
import { type CallTiming, useTalkCall } from "../lib/use-talk-call";
import TalkTranscript from "./TalkTranscript.vue";
import VoiceWave from "./VoiceWave.vue";

const props = defineProps<{
  timing: CallTiming;
  lang?: string;
  topic: string | null;
  showMistakes: boolean;
}>();
const emit = defineEmits<{ review: [detail: TalkDetail]; close: []; openHistory: []; micDenied: [] }>();

const call = useTalkCall(props.timing, (detail) => emit("review", detail));

const busy = computed(() => ["connecting", "sending", "replying", "ending"].includes(call.phase.value));
const tutorTyping = computed(() => call.phase.value === "connecting" || call.phase.value === "replying");
const canTalk = computed(() => ["listening", "thinking", "speaking", "tutor"].includes(call.phase.value));
const canFinish = computed(() => call.phase.value === "speaking" || call.phase.value === "thinking");

const STATUS: Record<string, string> = {
  connecting: "web.talk.connecting",
  tutor: "web.talk.tutorSpeaking",
  listening: "web.talk.listening",
  speaking: "web.talk.listening",
  sending: "web.talk.sending",
  replying: "web.talk.replying",
  thinking: "web.talk.thinking",
  failed: "web.talk.paused",
  ending: "web.talk.reviewing",
  reviewFailed: "web.talk.ended",
};
const statusText = computed(() => t(STATUS[call.phase.value] ?? "web.talk.listening"));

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
