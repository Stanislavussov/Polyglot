<template>
  <!-- Low on a phone, and one row on a phone on its side, so that the page's own box stays on the first screen. -->
  <section class="flex overflow-hidden rounded-3xl bg-surface" aria-labelledby="route-offer-title">
    <!-- The upper part of the way, with the hut: a strip as narrow as this one cannot hold the whole hill. -->
    <div class="relative w-28 shrink-0 overflow-hidden max-[359px]:hidden sm:w-56 [@media(max-height:500px)]:w-28" aria-hidden="true">
      <ShortPicture :route="{ days: 7, day: 5, over: false }" class="!absolute inset-y-0 -right-3 w-48 sm:right-0 sm:w-56" />
    </div>
    <div class="relative flex min-w-0 flex-1 flex-col gap-3 p-4 lg:flex-row lg:items-center lg:gap-6 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center" :class="!lasting && 'lg:pr-16 [@media(max-height:500px)]:pr-14'">
      <div class="min-w-0 flex-1">
        <h2 id="route-offer-title" class="text-xl font-bold" :class="!lasting && 'max-lg:pr-8 [@media(max-height:500px)]:pr-0'">{{ t(hasAscent ? "web.path.choice.title" : "web.short.hook") }}</h2>
        <p class="mt-1 text-sm text-ink-muted">{{ t(hasAscent ? "web.path.choice.offer" : "web.short.hookText") }}</p>
      </div>
      <a href="/path/" class="btn-primary shrink-0 self-start lg:self-center [@media(max-height:500px)]:self-center" @click="open">{{ t(hasAscent ? "web.firstSteps.plan" : "web.path.start") }}</a>
      <button v-if="!lasting" type="button" class="state-layer absolute right-1 top-1 grid size-11 place-items-center rounded-full text-ink-muted lg:right-3 lg:top-1/2 lg:-translate-y-1/2 [@media(max-height:500px)]:top-1/2 [@media(max-height:500px)]:-translate-y-1/2" :aria-label="t('web.push.noticeClose')" @click="emit('hide')">
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { t } from "../vue/i18n";
import { isPlainClick } from "../lib/navigation";
import { client } from "../vue/client";
import { hasAscent } from "../vue/study-way";
import ShortPicture from "./ShortPicture.vue";

/** `lasting`: on a page of its own, so it cannot be put away and its button is a plain link. */
const props = defineProps<{ lasting?: boolean }>();
const emit = defineEmits<{ open: []; hide: [] }>();

function open(event: MouseEvent): void {
  // The button has said it: a short route. Only with the Ascent open is there more to choose from.
  if (!hasAscent.value) client.studyWay.keepShort(true);
  if (props.lasting || !isPlainClick(event)) return;
  event.preventDefault();
  emit("open");
}
</script>
