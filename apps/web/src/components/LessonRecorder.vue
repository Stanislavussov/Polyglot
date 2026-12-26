<template>
  <div class="space-y-6">
    <div class="card space-y-5">
      <div class="flex flex-wrap items-center gap-3">
        <span class="size-3 shrink-0 animate-pulse rounded-full bg-danger" aria-hidden="true" />
        <h2 ref="heading" tabindex="-1" class="min-w-0 flex-1 text-xl font-semibold outline-none">{{ t("web.lesson.recording") }}</h2>
        <span class="shrink-0 text-xl tabular-nums" aria-hidden="true">{{ clock }}</span>
      </div>

      <ul class="space-y-3">
        <li v-for="track in tracks" :key="track" class="space-y-2">
          <VoiceWave :level="() => recording.level(track)" :processing="false" :label="t(`web.lesson.track.${track}`)" />
          <div v-if="warnings[track]" role="alert" class="space-y-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
            <p class="flex items-start gap-3">
              <TriangleAlert class="size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0">{{ t(`web.lesson.warn.${track}.${warnings[track]}`) }}</span>
            </p>
            <button v-if="track === 'teacher' && warnings[track] === 'ended'" type="button" class="btn-secondary" @click="recording.reshare()">
              <ScreenShare class="size-4" aria-hidden="true" />{{ t("web.lesson.reshare") }}
            </button>
          </div>
        </li>
      </ul>

      <p v-if="reshareFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.lesson.error.share_cancelled") }}</p>
      <p v-if="stoppedCode" role="alert" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
        {{ t(stoppedCode === "too_long" ? "web.lesson.tooLong" : "web.lesson.stopped") }}
      </p>
      <p v-if="isIncomplete" role="status" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t("web.lesson.lost") }}</p>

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
      <p v-if="lines.length === 0" class="text-ink-muted">{{ t("web.lesson.transcriptEmpty") }}</p>
      <TalkTranscript v-else :lines="lines" :show-mistakes="false" kind="lesson" aria-live="polite" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { RotateCcw, ScreenShare, Square, TriangleAlert } from "lucide-vue-next";
import { computed, nextTick, onMounted, useTemplateRef } from "vue";
import { type LessonRecording, recordingWarnings } from "../client/lesson-recording";
import { t } from "../vue/i18n";
import { fieldsOf } from "../vue/use-screen";
import MonsterLoader from "./MonsterLoader.vue";
import TalkTranscript from "./TalkTranscript.vue";
import VoiceWave from "./VoiceWave.vue";

const { recording } = defineProps<{ recording: LessonRecording }>();
const emit = defineEmits<{ close: [] }>();
const heading = useTemplateRef("heading");

const { phase, lines, tracks, elapsedMs, isIncomplete, stoppedCode, reshareFailed } = fieldsOf(recording);
const warnings = computed(() => recordingWarnings(recording.get()));

const clock = computed(() => {
  const total = Math.floor(elapsedMs.value / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
});

// The recording replaces the setup: focus follows it, so a screen reader starts from its title.
onMounted(() => nextTick(() => heading.value?.focus()));
</script>
