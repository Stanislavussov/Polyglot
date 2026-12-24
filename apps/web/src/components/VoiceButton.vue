<template>
  <button
    v-if="gate.shown"
    type="button"
    class="relative grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60"
    :class="recording ? 'bg-surface-muted text-ink hover:bg-primary-soft' : 'text-ink-muted hover:bg-surface-muted hover:text-ink'"
    :aria-label="name"
    :title="name"
    :disabled="disabled"
    @mousedown.prevent
    @click="onClick"
  >
    <Square v-if="recording" class="size-5" fill="currentColor" aria-hidden="true" />
    <span v-else class="relative">
      <Mic :class="['size-5', gate.gem && 'opacity-60']" aria-hidden="true" />
      <PaidBadge v-if="gate.gem" corner class="!-bottom-1.5 !-right-1.5" />
    </span>
  </button>
</template>

<script setup lang="ts">
import { Mic, Square } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { type PaidFeatureEmits, type PaidFeatureProps, usePaidFeature } from "../lib/paid-features";
import PaidBadge from "./PaidBadge.vue";

const props = defineProps<PaidFeatureProps & { recording: boolean; disabled: boolean }>();
const emit = defineEmits<PaidFeatureEmits & { start: []; stop: [] }>();

const { gate, nameOf, press } = usePaidFeature("voiceInput", () => props.access, (id) => emit("locked", id));
const name = computed(() => (props.recording ? t("web.voice.stop") : nameOf(t("web.voice.record"))));

// The lock is checked before recording: a learner used to say the whole sentence and only then hear it was not in their plan.
function onClick(): void {
  if (props.recording) emit("stop");
  else press(() => emit("start"));
}
</script>
