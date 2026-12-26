<template>
  <!-- One of these is the other person's. What the learner puts aside fades and can be taken back; the last one is handed over. -->
  <div>
    <p :id="howId" class="text-base">{{ shelf.how }}</p>
    <ul class="mt-3 grid grid-cols-4 gap-1" :aria-describedby="howId">
      <li v-for="(thing, index) in shelf.things" :key="index">
        <button type="button" class="flex min-h-16 w-full items-end justify-center gap-0.5 rounded-xl py-1 transition-opacity duration-300 enabled:hover:bg-surface-muted motion-reduce:transition-none" :class="aside.includes(index) && 'opacity-25 grayscale'" :aria-pressed="aside.includes(index)" :aria-label="thing.label" :disabled="disabled" @click="emit('toggle', index)">
          <BackpackIcon class="h-14 w-12 shrink-0" v-bind="look(thing)" />
          <component :is="INSIDE[thing.inside]" class="size-5 shrink-0" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <button v-if="last !== null && !disabled" type="button" class="btn-secondary mt-3 w-full" @click="emit('give', last)">{{ shelf.give }}</button>
  </div>
</template>

<script setup lang="ts">
import { BookOpen, Headphones, Umbrella } from "lucide-vue-next";
import { type Component, computed, useId } from "vue";
import type { SceneShelf } from "../lib/types";
import BackpackIcon from "./BackpackIcon.vue";

const INSIDE: Record<string, Component> = { umbrella: Umbrella, book: BookOpen, headphones: Headphones };

const props = defineProps<{ shelf: SceneShelf; aside: number[]; disabled?: boolean }>();
const emit = defineEmits<{ toggle: [index: number]; give: [index: number] }>();
const howId = useId();
const look = ({ color, size, detail }: SceneShelf["things"][number]) => ({ color, size, detail });
/** The only one not put aside. */
const last = computed(() => {
  const left = props.shelf.things.flatMap((_, index) => (props.aside.includes(index) ? [] : [index]));
  return left.length === 1 ? (left[0] ?? null) : null;
});
</script>
