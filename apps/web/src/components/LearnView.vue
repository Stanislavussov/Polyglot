<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.title") }}</h1>
    <p class="mt-3 text-base text-ink-muted">{{ t("web.learn.subtitle") }}</p>

    <div v-for="group in groups" :key="group.key" class="mt-8">
      <h2 class="text-2xl font-semibold">{{ t(`web.learn.hub.group.${group.key}`) }}</h2>
      <ul class="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
        <li
          v-for="(mode, index) in visibleModes(group.modes)"
          :key="mode.key"
          :class="visibleModes(group.modes).length % 2 === 1 && index === visibleModes(group.modes).length - 1 ? 'sm:col-span-2' : ''"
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
import {
  AudioLines,
  ListChecks,
  MessageSquareQuote,
  MessagesSquare,
  MonitorPlay,
  Newspaper,
  Presentation,
  SpellCheck2,
  WandSparkles,
  Worm,
} from "lucide-vue-next";
import { type Component, onMounted, ref } from "vue";
import { HUE_SOLID, HUE_WASH, type Hue } from "../lib/hues";
import { t } from "../lib/i18n";
import { loadMe } from "../lib/me-store";

interface Mode {
  key: string;
  href: string;
  icon: Component;
  hue: Hue;
  /** Shown only to learners who have live conversation and lesson recording (testers while they are tested). */
  talk?: true;
}

// A game first, for a spare minute; then ways to collect words, ways to train them second. Flashcards are not here: Review has its own place in the menu. Each mode wears its own hue so the tiles
// read apart at a glance; colour never stands alone, the icon and the title always come with it.
const groups: readonly { key: "play" | "discover" | "practice"; modes: readonly Mode[] }[] = [
  { key: "play", modes: [{ key: "snake", href: "/learn/snake/", icon: Worm, hue: "green" }] },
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
      { key: "talk", href: "/learn/talk/", icon: AudioLines, hue: "red", talk: true },
      { key: "lesson", href: "/learn/lesson/", icon: Presentation, hue: "green", talk: true },
      { key: "grammar", href: "/learn/grammar/", icon: SpellCheck2, hue: "blue" },
      { key: "mentor", href: "/learn/mentor/", icon: MessagesSquare, hue: "violet" },
      { key: "mistakes", href: "/learn/mistakes/", icon: ListChecks, hue: "yellow", talk: true },
    ],
  },
];

const talk = ref(false);
onMounted(async () => {
  talk.value = (await loadMe())?.features.talk === true;
});

function visibleModes(modes: readonly Mode[]): readonly Mode[] {
  return talk.value ? modes : modes.filter((mode) => !mode.talk);
}
</script>
