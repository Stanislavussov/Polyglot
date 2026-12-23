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
            class="state-layer flex h-full overflow-hidden rounded-3xl bg-surface sm:flex-col"
          >
            <!-- Beside the text on a phone, so the whole list stays short; edge to edge above it from sm up, as on the landing. -->
            <span :class="['grid w-28 shrink-0 place-items-center sm:h-36 sm:w-full', HUE_SOFT[mode.hue]]">
              <ShapeIcon :hue="mode.hue" :lobes="mode.lobes" class="size-20 sm:size-24"><component :is="mode.icon" class="size-8 sm:size-9" /></ShapeIcon>
            </span>
            <span class="block min-w-0 self-center p-5 sm:self-auto sm:p-6">
              <span class="block text-xl font-semibold">{{ t(`web.learn.hub.${mode.key}.title`) }}</span>
              <span class="mt-1 block text-base text-ink-muted">{{ t(`web.learn.hub.${mode.key}.desc`) }}</span>
            </span>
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
import { HUE_SOFT, type Hue } from "../lib/hues";
import { t } from "../lib/i18n";
import { loadMe, me } from "../lib/me-store";
import ShapeIcon from "./ShapeIcon.vue";

interface Mode {
  key: string;
  href: string;
  icon: Component;
  hue: Hue;
  /** Scallops of the icon's shape: a different outline per mode, so tiles differ by more than colour. */
  lobes: number;
  /** Shown only to those who have it: lessons and mistakes to testers, the talk with the tutor to the admin. */
  needs?: "talk" | "liveTalk";
}

// A game first, for a spare minute; then ways to collect words, ways to train them second. Flashcards are not here: Review has its own place in the menu. Each mode wears its own hue so the tiles
// read apart at a glance; colour never stands alone, the icon and the title always come with it.
const groups: readonly { key: "play" | "discover" | "practice"; modes: readonly Mode[] }[] = [
  { key: "play", modes: [{ key: "snake", href: "/learn/snake/", icon: Worm, hue: "green", lobes: 8 }] },
  {
    key: "discover",
    modes: [
      { key: "pick", href: "/learn/pick/", icon: WandSparkles, hue: "violet", lobes: 12 },
      { key: "expressions", href: "/learn/expressions/", icon: MessageSquareQuote, hue: "yellow", lobes: 6 },
      { key: "videos", href: "/learn/videos/", icon: MonitorPlay, hue: "red", lobes: 8 },
      { key: "articles", href: "/learn/articles/", icon: Newspaper, hue: "blue", lobes: 4 },
    ],
  },
  {
    key: "practice",
    modes: [
      { key: "talk", href: "/learn/talk/", icon: AudioLines, hue: "red", lobes: 9, needs: "liveTalk" },
      { key: "lesson", href: "/learn/lesson/", icon: Presentation, hue: "green", lobes: 5, needs: "talk" },
      { key: "grammar", href: "/learn/grammar/", icon: SpellCheck2, hue: "blue", lobes: 7 },
      { key: "mentor", href: "/learn/mentor/", icon: MessagesSquare, hue: "violet", lobes: 10 },
      { key: "mistakes", href: "/learn/mistakes/", icon: ListChecks, hue: "yellow", lobes: 4, needs: "talk" },
    ],
  },
];

// Known already when the menu opened this page: starting from false made these tiles push the others down.
const features = ref(me.value?.features);
onMounted(async () => {
  features.value = (await loadMe())?.features;
});

function visibleModes(modes: readonly Mode[]): readonly Mode[] {
  return modes.filter((mode) => !mode.needs || features.value?.[mode.needs] === true);
}
</script>
