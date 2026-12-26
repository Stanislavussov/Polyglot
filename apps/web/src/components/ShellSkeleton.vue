<template>
  <div class="flex min-h-dvh flex-col md:flex-row" aria-busy="true">
    <p class="sr-only" role="status">{{ label }}</p>

    <aside class="app-sidebar hidden shrink-0 flex-col overflow-hidden bg-sidebar md:flex md:h-screen" aria-hidden="true">
      <div class="flex h-16 items-center gap-2.5 whitespace-nowrap px-5 font-display text-base font-extrabold leading-5 tracking-tight text-sidebar-fg"><BrandMark class="size-8" /> <span>Polyglot <br />Monster</span></div>
      <!-- NavList's three groups, headings included, line for line. -->
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pb-4 pt-1 [.sidebar-collapsed_&]:pt-4">
        <div v-for="(widths, index) in navWidths" :key="index" :class="index > 0 && MENU_GROUP_DIVIDER">
          <div :class="['sb-label px-3', index > 0 ? 'h-6 pt-1' : 'h-9 pt-4']"><div class="skeleton-dark h-3 w-20 rounded" /></div>
          <div class="space-y-1 [@media(max-height:850px)]:space-y-0">
            <div v-for="width in widths" :key="width" class="flex h-12 items-center gap-3 px-3 [@media(max-height:850px)]:h-10">
              <div class="skeleton-dark size-5 rounded-md" />
              <div class="sb-label skeleton-dark h-3 rounded" :style="{ width }" />
            </div>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-3 p-3">
        <div class="skeleton-dark size-10 rounded-full" />
        <div class="sb-label flex-1 space-y-1.5">
          <div class="skeleton-dark h-3 w-24 rounded" />
          <div class="skeleton-dark h-2.5 w-12 rounded" />
        </div>
      </div>
    </aside>

    <header class="flex h-14 items-center gap-3 bg-canvas px-3 text-sidebar-fg md:hidden" aria-hidden="true">
      <span class="flex items-center gap-2 pl-1 font-display text-xl font-extrabold tracking-tight"><BrandMark class="size-7" /> Polyglot Monster</span>
      <div class="ml-auto grid size-11 place-items-center"><div class="skeleton-dark h-4 w-6 rounded" /></div>
    </header>

    <main class="min-w-0 flex-1" :aria-hidden="placeholder ? undefined : 'true'">
      <!-- The place of the banner; its text needs the learner's language, which is not loaded yet. The inline script in
           BaseLayout gives it the height of the last visit. -->
      <div v-if="!onboarding" class="early-banner" aria-hidden="true" />
      <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-8 md:py-10">
        <!-- Same line as the page's own title; the inline script in BaseLayout fills it before the app loads. -->
        <h1 :class="placeholder ? 'sr-only' : 'page-title'" data-early-title>{{ title || "\u00a0" }}</h1>
        <!-- The input needs nothing from the server: typing starts before the app has loaded. -->
        <!-- A copy of the translate page's ComposerCard, box for box, so nothing moves when the app takes over. -->
        <!-- Desktop holds the greeting's line, so the box does not drop when the app takes over. -->
        <template v-if="placeholder">
          <!-- The action row every mode keeps above the box; phones hold the history button in it. -->
          <div class="flex min-h-11 justify-end" aria-hidden="true"><span class="skeleton size-11 rounded-full md:hidden" /></div>
          <div class="hidden items-center gap-3 pb-4 pl-5 pt-[8vh] md:flex" aria-hidden="true">
            <MonsterMark class="size-10" />
            <span class="skeleton h-9 w-72 rounded" />
          </div>
        </template>
        <div v-if="placeholder" class="mt-4 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] xl:items-start">
          <div class="xl:col-start-1 xl:row-start-1">
            <div class="composer">
              <label class="sr-only" :for="EARLY_INPUT_ID">{{ placeholder }}</label>
              <textarea
                :id="EARLY_INPUT_ID"
                v-model="earlyText"
                class="block max-h-[40dvh] min-h-32 w-full resize-none bg-transparent px-2 py-2.5 text-base text-ink placeholder:text-ink-muted focus:outline-none md:min-h-20"
                rows="1"
                maxlength="500"
                enterkeyhint="send"
                :placeholder="placeholder"
              />
              <div class="flex items-center gap-2" aria-hidden="true">
                <span class="grid size-11 place-items-center rounded-full text-ink-muted"><Mic class="size-5" /></span>
                <span class="ml-auto grid size-11 place-items-center rounded-full bg-primary-off text-primary-fg"><ArrowUp class="size-5" /></span>
              </div>
            </div>
            <p class="relative mt-2 hidden px-3 text-sm md:block [@media(pointer:coarse)]:hidden" aria-hidden="true">&nbsp;<span class="skeleton absolute inset-y-1 left-3 w-64 max-w-full rounded" /></p>
          </div>
          <div class="card max-md:hidden xl:col-start-2 xl:row-span-2 xl:row-start-1" aria-hidden="true">
            <div class="skeleton h-4 w-40 rounded" />
          </div>
          <!-- Phones: the greeting under the box, as TranslateGreeting draws it there. -->
          <div class="flex flex-col items-start gap-4 px-2 pt-[8vh] md:hidden" aria-hidden="true">
            <MonsterMark class="size-14" />
            <span class="skeleton h-8 w-56 rounded" />
          </div>
        </div>
        <div v-else class="card mt-6" :class="{ 'max-w-4xl': narrow }"><MonsterLoader /></div>
      </div>
    </main>

    <!-- The quick buttons of the loaded app, shape for shape. -->
    <div class="fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] pt-1 shadow-dock md:hidden" aria-hidden="true">
      <div class="grid h-16 grid-cols-5 items-center px-1">
        <div v-for="n in 5" :key="n" class="flex flex-col items-center gap-1.5"><div class="skeleton h-7 w-12 rounded-full" /><div class="skeleton h-2.5 w-10 rounded" /></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowUp, Mic } from "lucide-vue-next";
import { onMounted } from "vue";
import BrandMark from "./BrandMark.vue";
import MonsterMark from "./MonsterMark.vue";
import { EARLY_INPUT_ID, earlyFocused, earlyText, rememberedTitle } from "../lib/early-input";
import { MENU_GROUP_DIVIDER } from "../lib/nav-menu";
import MonsterLoader from "./MonsterLoader.vue";

// Rendered as static HTML by Astro before the app's JS loads, so it cannot rely on the
// loaded interface language: the caller passes the label in.
// `placeholder` turns the page's body into a usable input (the translate page).
// `narrow`: the review page's width, so the card does not shrink when the app takes over.
const props = defineProps<{ label: string; placeholder?: string; narrow?: boolean; onboarding?: boolean }>();

// Astro renders this on the server, where there is no storage: the inline script fills it there.
const title = typeof window === "undefined" ? "" : rememberedTitle();

onMounted(() => {
  const field = document.getElementById(EARLY_INPUT_ID);
  if (props.placeholder && earlyFocused.value && field instanceof HTMLTextAreaElement) {
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
});

const navWidths = [["60%", "72%", "52%", "38%", "58%"], ["55%", "48%", "66%"], ["62%", "40%"]];
</script>

<style scoped>
.early-banner {
  height: var(--banner-h, 2.75rem);
  background: var(--banner-bg, var(--color-primary-soft));
}

.skeleton,
.skeleton-dark {
  background: linear-gradient(
    90deg,
    var(--sk-base) 0%,
    var(--sk-base) 35%,
    var(--sk-shine) 50%,
    var(--sk-base) 65%,
    var(--sk-base) 100%
  );
  background-size: 300% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton {
  --sk-base: var(--color-surface-muted);
  --sk-shine: var(--color-line);
}

.skeleton-dark {
  --sk-base: var(--color-sidebar-hover);
  --sk-shine: var(--color-sidebar-active);
}



@keyframes shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}


</style>
