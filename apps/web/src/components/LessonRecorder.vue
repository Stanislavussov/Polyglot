<template>
  <div class="space-y-6">
    <div class="card space-y-5">
      <div class="flex flex-wrap items-center gap-3">
        <span class="size-3 shrink-0 animate-pulse rounded-full bg-danger" aria-hidden="true" />
        <h2 ref="heading" tabindex="-1" class="min-w-0 flex-1 text-xl font-semibold outline-none">{{ t("web.lesson.recording") }}</h2>
        <span class="shrink-0 text-xl tabular-nums" aria-hidden="true">{{ clock }}</span>
      </div>

      <ul class="space-y-3">
        <li v-for="track in recording.tracks.value" :key="track" class="space-y-2">
          <VoiceWave :level="recording.level(track)" :processing="false" :label="recording.label(track)" />
          <div v-if="recording.warnings.value[track]" role="alert" class="space-y-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
            <p class="flex items-start gap-3">
              <TriangleAlert class="size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0">{{ t(`web.lesson.warn.${track}.${recording.warnings.value[track]}`) }}</span>
            </p>
            <button v-if="track === 'teacher' && recording.warnings.value[track] === 'ended'" type="button" class="btn-secondary" @click="reshare">
              <ScreenShare class="size-4" aria-hidden="true" />{{ t("web.lesson.reshare") }}
            </button>
          </div>
        </li>
      </ul>

      <p v-if="reshareFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.lesson.error.share_cancelled") }}</p>
      <p v-if="recording.stoppedCode.value" role="alert" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
        {{ t(recording.stoppedCode.value === "too_long" ? "web.lesson.tooLong" : "web.lesson.stopped") }}
      </p>
      <p v-if="recording.lost.value > 0" role="status" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t("web.lesson.lost") }}</p>

      <div class="flex flex-wrap items-center gap-3">
        <div v-if="phase === 'recording'" class="page-action">
          <button type="button" class="btn-primary" @click="recording.end()">
            <Square class="size-4" aria-hidden="true" />{{ t("web.lesson.end") }}
          </button>
        </div>
        <div v-else-if="phase === 'finishing' || phase === 'reviewing'" class="min-w-0 flex-1">
          <MonsterLoader inline :label="t(phase === 'finishing' ? 'web.lesson.finishing' : 'web.talk.reviewing')" />
        </div>
        <template v-else-if="phase === 'reviewFailed'">
          <p role="alert" class="min-w-0 flex-1 text-sm text-danger">{{ t("web.lesson.reviewFailed") }}</p>
          <button type="button" class="btn-primary" @click="recording.retryReview()">
            <RotateCcw class="size-4" aria-hidden="true" />{{ t("web.talk.retry") }}
          </button>
          <button type="button" class="btn-secondary" @click="emit('close')">{{ t("web.lesson.history") }}</button>
        </template>
      </div>
    </div>

    <section class="card space-y-4" :aria-label="t('web.lesson.transcriptLive')">
      <h2 class="text-xl font-semibold">{{ t("web.lesson.transcriptLive") }}</h2>
      <p v-if="recording.lines.value.length === 0" class="text-ink-muted">{{ t("web.lesson.transcriptEmpty") }}</p>
      <TalkTranscript v-else :lines="recording.lines.value" :show-mistakes="false" kind="lesson" aria-live="polite" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { RotateCcw, ScreenShare, Square, TriangleAlert } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { t } from "../lib/i18n";
import type { useLessonRecording } from "../lib/use-lesson-recording";
import MonsterLoader from "./MonsterLoader.vue";
import TalkTranscript from "./TalkTranscript.vue";
import VoiceWave from "./VoiceWave.vue";

const props = defineProps<{ recording: ReturnType<typeof useLessonRecording> }>();
const emit = defineEmits<{ close: [] }>();
const heading = ref<HTMLElement | null>(null);
const reshareFailed = ref(false);

const phase = computed(() => props.recording.phase.value);

const clock = computed(() => {
  const total = Math.floor(props.recording.elapsedMs.value / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
});

async function reshare(): Promise<void> {
  reshareFailed.value = !(await props.recording.reshare());
}

// The recording replaces the setup: focus follows it, so a screen reader starts from its title.
onMounted(() => nextTick(() => heading.value?.focus()));
</script>
