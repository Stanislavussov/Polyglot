<template>
  <!-- One question, so equal tiles; each says what it is for. -->
  <ClimbCard aria-labelledby="path-choice">
    <h2 id="path-choice" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.path.choice.title") }}</h2>
    <div class="mt-4 grid gap-3">
      <button v-for="{ way, title, text } in ways" :key="way" type="button" class="choice !p-4" @click="emit('choose', way)">
        <span class="min-w-0"><span class="block text-base font-semibold">{{ t(title) }}</span><span class="mt-1 block text-base text-ink-muted">{{ t(text) }}</span></span>
      </button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Way } from "../client/study-way";
import { t } from "../vue/i18n";
import { hasAscent, hasShortRoute } from "../vue/study-way";
import ClimbCard from "./ClimbCard.vue";

const WAYS: readonly { way: Way; title: string; text: string }[] = [
  { way: "ascent", title: "web.learn.hub.path.title", text: "web.learn.hub.path.desc" },
  { way: "short", title: "web.short.title", text: "web.short.text" },
  { way: "free", title: "web.path.choice.free", text: "web.path.choice.freeText" },
];

/** `declined`: the learner studies freely already, so only the ways back are offered. */
const props = defineProps<{ declined: boolean }>();
const emit = defineEmits<{ choose: [way: Way] }>();

const ways = computed(() => {
  const open = { ascent: hasAscent.value, short: hasShortRoute.value, free: !props.declined };
  return WAYS.filter(({ way }) => open[way]);
});
</script>
