<template>
  <!-- One transcript for the live call and the review; a mistake is a button, so the fix is one tap or Enter away. -->
  <ol class="space-y-3">
    <li v-for="line in lines" :key="`${line.role}-${line.turnId}`" :class="['flex', line.role === 'user' ? 'justify-end' : 'justify-start']">
      <div
        :class="[
          'max-w-[85%] min-w-0 rounded-2xl px-4 py-3 text-base [overflow-wrap:anywhere]',
          line.role === 'user' ? 'bg-primary-soft text-primary-soft-fg' : 'bg-surface-muted',
        ]"
      >
        <span class="sr-only">{{ line.role === "user" ? t("web.talk.you") : t(kind === "lesson" ? "web.lesson.track.teacher" : "web.talk.tutor") }}: </span>
        <template v-for="(part, index) in parts(line)" :key="index">
          <PopoverRoot v-if="part.mistake">
            <PopoverTrigger
              class="rounded-sm underline decoration-danger decoration-wavy decoration-2 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              :aria-label="t('web.talk.mistakeLabel', { fragment: part.text })"
            >
              {{ part.text }}
            </PopoverTrigger>
            <PopoverPortal>
              <PopoverContent
                :side-offset="8"
                :collision-padding="16"
                class="z-30 w-80 max-w-[calc(100vw-2rem)] space-y-2 rounded-2xl border border-line bg-surface p-4 text-sm shadow-xl"
              >
                <p class="text-base">
                  <s>{{ part.mistake.fragment }}</s> → <b>{{ part.mistake.correction }}</b>
                </p>
                <p>{{ part.mistake.explanation }}</p>
                <p v-if="part.mistake.example" class="italic text-ink-muted">{{ part.mistake.example }}</p>
              </PopoverContent>
            </PopoverPortal>
          </PopoverRoot>
          <template v-else>{{ part.text }}</template>
        </template>
      </div>
    </li>
    <!-- Where the next line will appear, so the wait is seen where the eyes already are: the learner's words
         on their way in, then the tutor thinking over its answer. -->
    <li v-if="waiting?.who === 'user'" class="flex justify-end" role="status">
      <span class="flex h-12 items-center gap-1.5 rounded-2xl bg-primary-soft px-5 text-primary-soft-fg">
        <span class="sr-only">{{ waiting.label }}</span>
        <span v-for="n in 3" :key="n" class="talk-dot size-2 rounded-full bg-current" :style="{ animationDelay: `${(n - 1) * 160}ms` }" aria-hidden="true" />
      </span>
    </li>
    <li v-else-if="waiting?.who === 'assistant'" class="flex justify-start">
      <div class="w-80 max-w-[85%] rounded-2xl bg-surface-muted px-4 py-3"><MonsterThinking :label="waiting.label" /></div>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { t } from "../lib/i18n";
import { markMistakes, type TalkLine, type TalkWait, type TextPart } from "../lib/talk-transcript";
import MonsterThinking from "./MonsterThinking.vue";

const props = defineProps<{
  lines: readonly TalkLine[];
  showMistakes: boolean;
  waiting?: TalkWait | null;
  /** A lesson's other voice is the learner's teacher, not our tutor. */
  kind?: "talk" | "lesson";
}>();

function parts(line: TalkLine): TextPart[] {
  return props.showMistakes && line.role === "user" ? markMistakes(line.text, line.mistakes) : [{ text: line.text, mistake: null }];
}
</script>

<style scoped>
.talk-dot {
  animation: talk-dot 1.1s ease-in-out infinite;
}

@keyframes talk-dot {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-4px);
  }
}
</style>
