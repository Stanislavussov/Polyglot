<template>
  <!-- Nothing to choose while pronunciation is switched off for everybody. -->
  <div v-if="gate.shown" role="group" :aria-label="t('web.feed.way')" class="flex flex-wrap gap-2">
    <ToggleChip :pressed="!byEar" @click="emit('pick', false)"><BookOpen class="size-5" aria-hidden="true" />{{ t("web.feed.way.read") }}</ToggleChip>
    <ToggleChip :pressed="byEar" @click="press(() => emit('pick', true))"><Headphones class="size-5" aria-hidden="true" />{{ t("web.feed.way.ear") }}<PaidBadge v-if="gate.gem" /></ToggleChip>
  </div>
</template>

<script setup lang="ts">
import { BookOpen, Headphones } from "lucide-vue-next";
import { t } from "../vue/i18n";
import { type PaidFeatureEmits, type PaidFeatureProps, usePaidFeature } from "../vue/paid-features";
import PaidBadge from "./PaidBadge.vue";
import ToggleChip from "./ToggleChip.vue";

/** Whether the monster's word is read or heard. Hearing words is pronunciation, so it opens with the same plans. */
const props = defineProps<PaidFeatureProps & { byEar: boolean }>();
const emit = defineEmits<PaidFeatureEmits & { pick: [byEar: boolean] }>();
const { gate, press } = usePaidFeature("pronunciation", () => props.access, (id) => emit("locked", id));
</script>
