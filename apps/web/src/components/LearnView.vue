<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.title") }}</h1>
    <p class="mt-3 text-base text-ink-muted">{{ t("web.learn.subtitle") }}</p>
    <ul class="mt-6 grid gap-3 sm:grid-cols-2">
      <li v-for="mode in modes" :key="mode.key" class="card flex items-start gap-2 p-0 hover:bg-surface-muted">
        <a :href="mode.href" class="flex min-h-16 flex-1 items-start gap-4 p-4 sm:p-6">
          <span :class="['grid size-12 shrink-0 place-items-center rounded-full', HUE_SOFT.violet]">
            <component :is="mode.icon" class="size-6" aria-hidden="true" />
          </span>
          <span class="min-w-0">
            <span class="block text-xl font-semibold">{{ t(`web.learn.hub.${mode.key}.title`) }}</span>
            <span class="mt-1 block text-base text-ink-muted">{{ t(`web.learn.hub.${mode.key}.desc`) }}</span>
          </span>
        </a>
        <button
          type="button"
          class="m-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"
          :aria-label="`${t('web.learn.hub.info')}: ${t(`web.learn.hub.${mode.key}.title`)}`"
          :title="t('web.learn.hub.info')"
          @click="info = mode"
        >
          <Info class="size-5" aria-hidden="true" />
        </button>
      </li>
    </ul>

    <BottomSheet :open="info !== null" @close="info = null">
      <template #title>{{ info ? t(`web.learn.hub.${info.key}.title`) : "" }}</template>
      <p v-if="info" class="text-base">{{ t(`web.learn.hub.${info.key}.about`) }}</p>
      <template #footer>
        <a v-if="info" :href="info.href" class="btn-primary w-full py-3 text-center sm:w-auto sm:py-2">{{ t("web.learn.hub.open") }}</a>
      </template>
    </BottomSheet>
  </section>
</template>

<script setup lang="ts">
import {
  CircleCheckBig,
  Clapperboard,
  GraduationCap,
  Info,
  MessageCircleQuestion,
  Newspaper,
  Quote,
  Sparkles,
} from "lucide-vue-next";
import { ref } from "vue";
import { HUE_SOFT } from "../lib/hues";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";

// The bot's hub order (scenes/learn.scene.ts): new words, the drill, the open-ended sources; grammar check last.
// Pick, Cards and Check wear the icons they have in QuickNav, the sidebar and the composer menu.
const modes = [
  { key: "pick", href: "/learn/pick/", icon: Sparkles },
  { key: "cards", href: "/review/", icon: GraduationCap },
  { key: "videos", href: "/learn/videos/", icon: Clapperboard },
  { key: "articles", href: "/learn/articles/", icon: Newspaper },
  { key: "mentor", href: "/learn/mentor/", icon: MessageCircleQuestion },
  { key: "expressions", href: "/learn/expressions/", icon: Quote },
  { key: "grammar", href: "/learn/grammar/", icon: CircleCheckBig },
] as const;

type Mode = (typeof modes)[number];

const info = ref<Mode | null>(null);
</script>
