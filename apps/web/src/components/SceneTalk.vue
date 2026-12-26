<template>
  <!-- The talk of a scene, the same while it is played and when it is read again in the history. -->
  <ul class="space-y-3" data-talk>
    <li v-for="(line, index) in lines" :key="index" :class="['flex flex-col gap-2', line.role === 'user' ? 'items-end' : 'items-start']">
      <div :class="['max-w-[85%] min-w-0 rounded-2xl px-4 py-3 text-base [overflow-wrap:anywhere]', line.role === 'user' ? 'bg-primary-soft text-primary-soft-fg' : 'bg-surface-muted']">
        <span v-if="line.role === 'user'" class="sr-only">{{ t("web.talk.you") }}: </span>
        <template v-if="line.gave !== undefined">
          <BackpackIcon v-if="shelf?.things[line.gave]" class="h-18 w-12" :color="shelf.things[line.gave].color" :size="shelf.things[line.gave].size" :detail="shelf.things[line.gave].detail" :inside="shelf.things[line.gave].inside" />
          <span class="sr-only">{{ shelf?.things[line.gave]?.label }}</span>
        </template>
        <p v-else class="whitespace-pre-line" :lang="lang" v-bind="line.role === 'user' ? {} : READABLE">{{ line.content }}</p>
        <p v-if="line.meaning && translated.has(index)" class="mt-2 border-t border-line pt-2">{{ line.meaning }}</p>
      </div>
      <button v-if="line.meaning && !translated.has(index)" type="button" class="filter-reset -my-1 min-h-11" @click="translated.add(index)">{{ t("web.games.reveal") }}</button>
      <p v-if="line.better" class="max-w-[85%] text-base [overflow-wrap:anywhere]">
        <span class="text-sm text-ink-muted">{{ t("web.memes.better") }}: </span><span :lang="lang"><s>{{ line.better.said }}</s> → <b>{{ line.better.say }}</b></span>
      </p>
      <p v-for="aim in line.got ?? []" :key="aim" class="flex max-w-[85%] items-center gap-2 text-sm font-semibold">
        <Check class="size-5 shrink-0 text-hue-green" aria-hidden="true" />{{ aims[aim] }}
      </p>
    </li>
    <slot />
  </ul>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import { reactive } from "vue";
import { t } from "../lib/i18n";
import type { SceneLine, SceneShelf } from "../lib/types";
import { READABLE } from "../lib/word-help";
import BackpackIcon from "./BackpackIcon.vue";

defineProps<{ lines: SceneLine[]; lang: string; aims: string[]; shelf?: SceneShelf }>();

const translated = reactive(new Set<number>());
</script>
