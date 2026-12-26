<template>
  <!-- Nothing to turn off where the plan has no pronunciation: the game is silent then. -->
  <button v-if="access === 'ok'" type="button" role="switch" :aria-checked="gameVoiceOn" class="btn-icon shrink-0" :aria-label="t('web.run.sound')" :title="t('web.run.sound')" @click="gameVoiceOn = !gameVoiceOn">
    <component :is="gameVoiceOn ? Volume2 : VolumeX" :class="['size-4', { 'text-danger': !gameVoiceOn }]" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { Volume2, VolumeX } from "lucide-vue-next";
import { t } from "../vue/i18n";
import type { AudioAccess } from "../lib/types";
import { gameVoiceOn } from "../lib/word-game-settings";

defineProps<{ access: AudioAccess }>();
</script>
