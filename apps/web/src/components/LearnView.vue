<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.title") }}</h1>
    <p class="mt-3 text-base text-ink-muted">{{ t("web.learn.subtitle") }}</p>

    <div v-for="group in groups" :key="group.key" class="mt-8">
      <h2 class="text-2xl font-semibold">{{ t(`web.learn.hub.group.${group.key}`) }}</h2>
      <ul class="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
        <li
          v-for="(mode, index) in group.modes"
          :key="mode.key"
          :class="[
            'card relative overflow-hidden bg-gradient-to-br via-surface to-surface p-5 transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-lg sm:p-6',
            HUE_WASH[mode.hue],
            group.modes.length % 2 === 1 && index === group.modes.length - 1 ? 'sm:col-span-2' : '',
          ]"
        >
          <span :class="['grid size-14 place-items-center rounded-2xl shadow-sm', HUE_SOLID[mode.hue]]">
            <component :is="mode.icon" class="size-7" :stroke-width="2" aria-hidden="true" />
          </span>
          <!-- The link's ::after covers the whole tile, so the tile is one big tap target; the ⓘ button sits above it. -->
          <a :href="mode.href" class="mt-4 block text-xl font-semibold outline-none after:absolute after:inset-0">
            {{ t(`web.learn.hub.${mode.key}.title`) }}
          </a>
          <p class="mt-1 text-base text-ink-muted">{{ t(`web.learn.hub.${mode.key}.desc`) }}</p>
          <button
            type="button"
            class="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink sm:right-4 sm:top-4"
            :aria-label="`${t('web.learn.hub.info')}: ${t(`web.learn.hub.${mode.key}.title`)}`"
            :title="t('web.learn.hub.info')"
            @click="info = mode"
          >
            <Info class="size-5" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </div>

    <BottomSheet :open="info !== null" @close="info = null">
      <template #title>
        <span v-if="info" class="flex items-center gap-3">
          <span :class="['grid size-10 shrink-0 place-items-center rounded-xl', HUE_SOLID[info.hue]]">
            <component :is="info.icon" class="size-5" aria-hidden="true" />
          </span>
          {{ t(`web.learn.hub.${info.key}.title`) }}
        </span>
      </template>
      <p v-if="info" class="text-base">{{ t(`web.learn.hub.${info.key}.about`) }}</p>
      <template #footer>
        <a v-if="info" :href="info.href" class="btn-primary w-full py-3 text-center sm:w-auto sm:py-2">{{ t("web.learn.hub.open") }}</a>
      </template>
    </BottomSheet>
  </section>
</template>

<script setup lang="ts">
import { Info, Layers, MessageSquareQuote, MessagesSquare, MonitorPlay, Newspaper, SpellCheck2, WandSparkles } from "lucide-vue-next";
import { ref } from "vue";
import { HUE_SOLID, HUE_WASH, type Hue } from "../lib/hues";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";

interface Mode {
  key: string;
  href: string;
  icon: typeof Info;
  hue: Hue;
}

// Ways to collect words first, ways to train them second. Each mode wears its own hue so the tiles
// read apart at a glance; colour never stands alone, the icon and the title always come with it.
const groups: readonly { key: "discover" | "practice"; modes: readonly Mode[] }[] = [
  {
    key: "discover",
    modes: [
      { key: "pick", href: "/learn/pick/", icon: WandSparkles, hue: "violet" },
      { key: "expressions", href: "/learn/expressions/", icon: MessageSquareQuote, hue: "yellow" },
      { key: "videos", href: "/learn/videos/", icon: MonitorPlay, hue: "red" },
      { key: "articles", href: "/learn/articles/", icon: Newspaper, hue: "blue" },
    ],
  },
  {
    key: "practice",
    modes: [
      { key: "cards", href: "/review/", icon: Layers, hue: "green" },
      { key: "grammar", href: "/learn/grammar/", icon: SpellCheck2, hue: "blue" },
      { key: "mentor", href: "/learn/mentor/", icon: MessagesSquare, hue: "violet" },
    ],
  },
];

const info = ref<Mode | null>(null);
</script>
