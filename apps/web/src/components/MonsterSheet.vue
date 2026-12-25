<template>
  <!-- The editor of the monster's own page, over the page the learner is on. -->
  <BottomSheet :open="open" panel-class="lg:max-w-4xl" @close="emit('close')" @close-auto-focus="returnFocus">
    <template #title>{{ t("web.monster.title") }}</template>
    <MonsterEditor @saved="finish" />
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

let saved = false;

function finish(): void {
  saved = true;
  emit("close");
}

// A finished step is no longer a button, and the last one takes the whole list with it.
function returnFocus(event: Event): void {
  if (!saved) return;
  saved = false;
  event.preventDefault();
  (document.getElementById("first-steps-title") ?? document.querySelector("main"))?.focus();
}
</script>
