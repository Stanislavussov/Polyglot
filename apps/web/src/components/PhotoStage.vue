<template>
  <div class="relative overflow-hidden rounded-xl border border-line">
    <div class="max-h-[50dvh] overflow-auto overscroll-contain">
      <div ref="stage" class="relative" :class="zoomed ? 'w-[200%]' : 'w-full'" @click="emit('tap', $event)">
        <img :src="url" :alt="t('web.photo.alt')" class="block w-full" draggable="false" />
        <!-- What is drawn here is also written under the photo, where a screen reader finds it. -->
        <div aria-hidden="true"><slot /></div>
      </div>
    </div>
    <div class="absolute bottom-2 right-2 flex gap-3">
      <slot name="tools" />
      <button type="button" class="btn-icon" :aria-label="zoomName" :title="zoomName" @click="zoomed = !zoomed">
        <component :is="zoomed ? ZoomOut : ZoomIn" class="size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ZoomIn, ZoomOut } from "lucide-vue-next";
import { computed, ref, useTemplateRef } from "vue";
import { t } from "../lib/i18n";

defineProps<{ url: string }>();
const emit = defineEmits<{ tap: [event: MouseEvent] }>();

const stage = useTemplateRef<HTMLElement>("stage");
const zoomed = ref(false);
const zoomName = computed(() => t(zoomed.value ? "web.photo.zoomOut" : "web.photo.zoomIn"));

defineExpose({ stage });
</script>
