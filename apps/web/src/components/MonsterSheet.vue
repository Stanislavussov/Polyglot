<template>
  <!-- The editor of the monster's own page, over the page the learner is on. -->
  <BottomSheet :open="open" panel-class="lg:max-w-4xl" @close="emit('close')" @close-auto-focus="returnFocus">
    <template #title>{{ t("web.monster.title") }}</template>
    <MonsterEditor @saved="emit('close')" />
    <!-- The editor brings its own Save bar; the cross closes. -->
    <template #footer><span /></template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";
import MonsterEditor from "./MonsterEditor.vue";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

// The list that opened this sheet is closed by now: back to its button, which goes away once every step is done.
function returnFocus(event: Event): void {
  event.preventDefault();
  (document.getElementById("first-steps") ?? document.querySelector("main"))?.focus();
}
</script>
