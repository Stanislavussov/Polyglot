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
          :class="group.modes.length % 2 === 1 && index === group.modes.length - 1 ? 'sm:col-span-2' : ''"
        >
          <a
            :href="mode.href"
            :class="[
              'card block h-full bg-gradient-to-br via-surface to-surface p-5 outline-none transition-shadow hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring sm:p-6',
              HUE_WASH[mode.hue],
            ]"
          >
            <span :class="['grid size-14 place-items-center rounded-2xl shadow-sm', HUE_SOLID[mode.hue]]">
              <component :is="mode.icon" class="size-7" aria-hidden="true" />
            </span>
            <span class="mt-4 block text-xl font-semibold">{{ t(`web.learn.hub.${mode.key}.title`) }}</span>
            <span class="mt-1 block text-base text-ink-muted">{{ t(`web.learn.hub.${mode.key}.desc`) }}</span>
          </a>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { type Component } from "vue";
import { MessageSquareQuote, MessagesSquare, MonitorPlay, Newspaper, SpellCheck2, WandSparkles } from "lucide-vue-next";
import { HUE_SOLID, HUE_WASH, type Hue } from "../lib/hues";
import { t } from "../lib/i18n";

interface Mode {
  key: string;
  href: string;
  icon: Component;
  hue: Hue;
}

// Ways to collect words first, ways to train them second. Flashcards are not here: Review has its own place in the menu. Each mode wears its own hue so the tiles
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
      { key: "grammar", href: "/learn/grammar/", icon: SpellCheck2, hue: "blue" },
      { key: "mentor", href: "/learn/mentor/", icon: MessagesSquare, hue: "violet" },
    ],
  },
];
</script>
