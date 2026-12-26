<template>
  <!-- The monster itself, as an SVG group in a 64-unit box, for the wait animations to pose and move. Whose it is:
       `monster`, else the learner's own, else the app's, which takes the colour around it. -->
  <g class="monster-body" :style="color && { color, fill: color }" v-html="drawing" />
</template>

<script setup lang="ts">
import { DEFAULT_MONSTER, type Monster } from "@polyglot/core/learner-profile";
import { computed } from "vue";
import { drawMonster, type MonsterFace, monsterColor } from "../lib/monster-art";
import { ownMonster } from "../vue/own-monster";

const props = withDefaults(defineProps<{ monster?: Monster | null; face?: MonsterFace }>(), { monster: null, face: "calm" });

const shown = computed(() => props.monster ?? ownMonster.value);
const color = computed(() => (shown.value ? monsterColor(shown.value) : undefined));
const drawing = computed(() => drawMonster(shown.value ?? DEFAULT_MONSTER, props.face));
</script>
