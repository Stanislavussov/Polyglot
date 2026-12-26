<template>
  <!-- Nothing to turn off where the plan has no pronunciation: the game is silent then. -->
  <button v-if="access === 'ok'" type="button" role="switch" :aria-checked="on" class="btn-icon shrink-0" :aria-label="t('web.run.sound')" :title="t('web.run.sound')" @click="on = !on">
    <component :is="on ? Volume2 : VolumeX" :class="['size-4', { 'text-danger': !on }]" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { Volume2, VolumeX } from "lucide-vue-next";
import { t } from "../vue/i18n";
import type { AudioAccess } from "../lib/types";

defineProps<{ access: AudioAccess }>();
const on = defineModel<boolean>({ required: true });
</script>
