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
        <span class="sr-only">{{ line.role === "user" ? t("web.talk.you") : t("web.talk.tutor") }}: </span>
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
    <li v-if="pending" class="flex justify-end" aria-hidden="true">
      <TypingDots class="bg-primary-soft text-primary-soft-fg" />
    </li>
    <li v-if="tutorTyping && !pending" class="flex justify-start" aria-hidden="true">
      <TypingDots class="bg-surface-muted text-ink-muted" />
    </li>
  </ol>
</template>

<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { t } from "../lib/i18n";
import { markMistakes, type TalkLine, type TextPart } from "../lib/talk-transcript";
import TypingDots from "./TypingDots.vue";

const props = defineProps<{ lines: readonly TalkLine[]; showMistakes: boolean; pending?: boolean; tutorTyping?: boolean }>();

function parts(line: TalkLine): TextPart[] {
  return props.showMistakes && line.role === "user" ? markMistakes(line.text, line.mistakes) : [{ text: line.text, mistake: null }];
}
</script>
