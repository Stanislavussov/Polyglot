<template>
  <div class="relative overflow-hidden rounded-xl border border-line">
    <div ref="view" class="max-h-[50dvh] overflow-auto overscroll-contain" @touchstart.passive="onFingers" @touchmove="onPinch" @touchend.passive="onLift" @touchcancel.passive="onLift">
      <div ref="stage" class="relative" :style="{ width: `${zoom * 100}%` }" @click="emit('tap', $event)">
        <img :src="url" :alt="t('web.photo.alt')" class="block w-full" draggable="false" />
        <!-- What is drawn here is also written under the photo, where a screen reader finds it. -->
        <div aria-hidden="true"><slot /></div>
      </div>
    </div>
    <div class="absolute bottom-2 right-2 flex gap-3">
      <slot name="tools" />
      <button type="button" class="btn-icon" :aria-label="zoomName" :title="zoomName" @click="zoom = zoomed ? 1 : 2">
        <component :is="zoomed ? ZoomOut : ZoomIn" class="size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ZoomIn, ZoomOut } from "lucide-vue-next";
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { t } from "../vue/i18n";
import { between, clampZoom, distance, type Point, scrollKeeping } from "../lib/photo-zoom";

defineProps<{ url: string }>();
const emit = defineEmits<{ tap: [event: MouseEvent] }>();

const stage = useTemplateRef<HTMLElement>("stage");
const view = useTemplateRef<HTMLElement>("view");
const zoom = ref(1);
const zoomed = computed(() => zoom.value > 1);
const zoomName = computed(() => t(zoomed.value ? "web.photo.zoomOut" : "web.photo.zoomIn"));

// The page itself does not zoom on a phone (BaseLayout), and small print is too small to aim at: the photo zooms alone.
let pinch: { apart: number; zoom: number; held: Point } | null = null;
/** Until the last finger is up: the one that stays must not pull the sheet down. */
let pinched = false;

function twoFingers({ touches }: TouchEvent): [Point, Point] | null {
  const [a, b] = touches;
  if (!a || !b || touches.length !== 2) return null;
  // A finger on a handle is stretching a phrase.
  if ([a, b].some(({ target }) => (target as Element).closest("[data-handle]"))) return null;
  return [
    { x: a.clientX, y: a.clientY },
    { x: b.clientX, y: b.clientY },
  ];
}

function onFingers(event: TouchEvent): void {
  const fingers = twoFingers(event);
  const area = stage.value?.getBoundingClientRect();
  pinch = null;
  if (!fingers || !area) return;
  const middle = between(...fingers);
  const held = { x: (middle.x - area.left) / area.width, y: (middle.y - area.top) / area.height };
  pinch = { apart: Math.max(1, distance(...fingers)), zoom: zoom.value, held };
  pinched = true;
}

function onPinch(event: TouchEvent): void {
  if (!pinched) return;
  event.stopPropagation();
  const fingers = twoFingers(event);
  if (!pinch || !fingers) return;
  if (event.cancelable) event.preventDefault();
  const { held } = pinch;
  zoom.value = clampZoom((pinch.zoom * distance(...fingers)) / pinch.apart);
  const middle = between(...fingers);
  void nextTick(() => {
    if (!view.value || !stage.value) return;
    const window = view.value.getBoundingClientRect();
    const under = { x: middle.x - window.left, y: middle.y - window.top };
    view.value.scrollTo(scrollKeeping(held, stage.value.getBoundingClientRect(), under));
  });
}

function onLift(event: TouchEvent): void {
  pinch = null;
  if (event.touches.length === 0) pinched = false;
}

defineExpose({ stage });
</script>
