<template>
  <!-- An empty page greets instead of sitting blank; the phrase changes per visit and with the time of day.
       Desktop sets it in one line above the box, flush with where the box's text starts (pl-5 = its border, p-3 and px-2):
       centred, it floated off-axis because history takes the right column. Phones stack it centred under the box: the box spans the
       full width there, so left-aligned it looked as if it had slid off. Desktop adds no top gap of its own: the shell's
       padding and the action row above already hold the box low enough, and 8vh on top of them left a hole on tall screens. -->
  <div :class="inline ? 'flex items-center gap-3 pb-4 pl-5 text-left' : 'flex flex-col items-center gap-4 pt-[8vh] text-center'">
    <MonsterMark :class="inline ? 'size-10' : 'size-14'" />
    <p :class="['font-semibold text-ink', inline ? 'text-3xl' : 'text-2xl']">{{ t(phrase) }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComposerMode } from "../lib/composer-modes";
import { t } from "../lib/i18n";
import { modeGreeting } from "../lib/translate-greeting";
import MonsterMark from "./MonsterMark.vue";

const props = withDefaults(defineProps<{ inline?: boolean; mode?: ComposerMode }>(), { mode: "translate" });

// One draw per visit, so switching modes back to Translate does not change the phrase.
const hour = new Date().getHours();
const random = Math.random();
const phrase = computed(() => modeGreeting(props.mode, hour, random));
</script>
