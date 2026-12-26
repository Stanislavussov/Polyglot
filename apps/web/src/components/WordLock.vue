<template>
  <!-- Every word stays in sight: a riddle is solved by ruling words out, and a drum would hide three of the four. -->
  <LockBody :open="open" :shut="shut" :label="label">
    <div class="space-y-3 p-3 sm:p-4" @keydown.enter.prevent="emit('submit')">
      <fieldset v-for="(dial, i) in text.dials" :key="i" class="dial min-w-0" :disabled="open">
        <legend :lang="lang" class="mb-1 px-1 text-sm font-medium">{{ dial.name }}<span v-if="translation" :lang="into" class="hint ml-2 font-normal">{{ translation.dials[i]?.name }}</span></legend>
        <div class="keys">
          <label v-for="(word, option) in dial.words" :key="option" :class="['key', { chosen: chosen[i] === option }]">
            <input type="radio" class="sr-only" :name="`${id}-${i}`" :value="option" :checked="chosen[i] === option" @change="choose(i, option)" />
            <span class="min-w-0">
              <span :lang="lang" class="word block break-words text-sm font-semibold">{{ word }}</span>
              <span v-if="translation" :lang="into" class="hint word block break-words text-sm">{{ translation.dials[i]?.words[option] }}</span>
            </span>
            <!-- On the corner, not beside the word: a choice must not wrap it and move the keys. -->
            <span v-if="chosen[i] === option" class="mark" aria-hidden="true"><Check class="size-3.5" :stroke-width="3" /></span>
          </label>
        </div>
      </fieldset>
    </div>
  </LockBody>
</template>

<script setup lang="ts">
import type { StoryText } from "@polyglot/core/lock-books";
import { Check } from "lucide-vue-next";
import { useId } from "vue";
import { haptic } from "../platform/haptics";
import LockBody from "./LockBody.vue";

defineProps<{
  text: StoryText;
  lang: string;
  /** The same words in the learner's own language, once they asked for them. */
  translation: StoryText | null;
  into: string;
  /** The word chosen on each dial; -1 before the first choice. */
  chosen: readonly number[];
  open: boolean;
  shut: boolean;
  label: string;
}>();
const emit = defineEmits<{ turn: [dial: number, option: number]; submit: [] }>();
const id = useId();

function choose(dial: number, option: number): void {
  haptic("tick");
  emit("turn", dial, option);
}
</script>

<style scoped>
.dial {
  container-type: inline-size;
}
.keys {
  display: grid;
  gap: 0.375rem;
}
/* On a narrow phone two columns would cut "Дүйсенбіде" and "Großmutter" in half. */
@container (min-width: 17.5rem) {
  .keys {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.key {
  position: relative;
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  padding: 0.375rem 0.625rem;
  border-radius: 0.75rem;
  background-color: color-mix(in srgb, var(--color-monster-eye) 8%, var(--color-candy-ink));
  cursor: pointer;
  hyphens: auto;
}
.key:hover {
  background-color: color-mix(in srgb, var(--color-monster-eye) 18%, var(--color-candy-ink));
}
.key.chosen {
  background-color: var(--color-candy-yellow);
  color: var(--color-candy-ink);
}
.mark {
  position: absolute;
  top: -0.375rem;
  right: -0.25rem;
  padding: 0.1875rem;
  border-radius: 9999px;
  background-color: var(--color-candy-ink);
  color: var(--color-candy-yellow);
}
.key:has(:focus-visible) {
  outline: 3px solid var(--color-monster-eye);
  outline-offset: 2px;
}
fieldset:disabled .key {
  cursor: default;
}
fieldset:disabled .key:not(.chosen) {
  background-color: transparent;
}
.word::first-letter {
  text-transform: uppercase;
}
.hint {
  color: color-mix(in srgb, var(--color-monster-eye) 78%, var(--color-candy-ink));
}
.chosen .hint {
  color: inherit;
}
</style>
