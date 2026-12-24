<template>
  <!-- The name always stands beside it, so for a screen reader the picture says nothing new. -->
  <span class="grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft font-semibold text-primary-soft-fg" aria-hidden="true">
    <img v-if="url && !failed" :src="url" alt="" loading="lazy" referrerpolicy="no-referrer" class="size-full object-cover" @error="failed = true" />
    <template v-else>{{ [...name][0]?.toUpperCase() }}</template>
  </span>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";

const props = defineProps<{ name: string; url: string | null }>();

const failed = ref(false);
watch(() => props.url, () => {
  failed.value = false;
});
</script>
