<template>
  <button
    v-if="gate.shown"
    type="button"
    :class="['btn-icon', small && '-my-1']"
    :aria-label="nameOf(t('web.audio.listenLabel', { text }))"
    :title="nameOf(t('web.audio.listen'))"
    :aria-busy="loading"
    @click="press(() => sound.play(props))"
  >
    <LoaderCircle v-if="loading" :class="[ICON, 'animate-spin']" aria-hidden="true" />
    <Volume2 v-else :class="[ICON, gate.gem && 'opacity-60']" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { LoaderCircle, Volume2 } from "lucide-vue-next";
import { createPronunciation, type SpokenText } from "../client/pronunciation";
import { t } from "../vue/i18n";
import { type PaidFeatureEmits, type PaidFeatureProps, usePaidFeature } from "../vue/paid-features";
import { fieldsOf, useScreen } from "../vue/use-screen";

// `small` sits inside a line of text (a translation row): the same 36px button as every card button, its margin
// trimmed so the line does not grow.
const props = defineProps<PaidFeatureProps & SpokenText & { text: string; small?: boolean }>();
const ICON = "size-4";
/** A message key for the card to show; the button itself has no room for text. */
const emit = defineEmits<PaidFeatureEmits & { notice: [key: string] }>();
const { gate, nameOf, press } = usePaidFeature("pronunciation", () => props.access, (id) => emit("locked", id));

const sound = useScreen(createPronunciation, {
  onLocked: () => emit("locked", "pronunciation"),
  onFailed: (key) => emit("notice", key),
});
const { loading } = fieldsOf(sound);
</script>
