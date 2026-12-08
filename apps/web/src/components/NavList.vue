<template>
  <nav class="flex flex-col gap-1 px-3 py-4" aria-label="Polyglot Monster">
    <SidebarTip v-for="item in items" :key="item.page" :text="t(item.label)" :collapsed="collapsed">
    <a
      :href="item.href"
      :aria-label="collapsed ? t(item.label) : undefined"
      :aria-current="active(item.page) ? 'page' : undefined"
      @click="onClick($event, item.page)"
      :class="[
        'group flex min-h-11 items-center gap-3 rounded-full py-1.5 pl-1.5 pr-4 text-sm font-semibold transition-colors',
        active(item.page) ? 'bg-sidebar-active text-sidebar-fg' : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg',
      ]"
    >
      <span
        :class="[
          'grid size-8 shrink-0 place-items-center rounded-full transition-colors',
          item.page === page ? HUE_SOLID[item.hue] : HUE_SOFT[item.hue],
        ]"
      >
        <component :is="item.icon" class="size-[18px]" aria-hidden="true" />
      </span>
      <span class="sb-label truncate whitespace-nowrap">{{ t(item.label) }}</span>
    </a>
    </SidebarTip>
  </nav>
</template>

<script setup lang="ts">
import { BookOpen, GraduationCap, Languages, Sparkles, TrendingUp } from "lucide-vue-next";
import { HUE_SOFT, HUE_SOLID } from "../lib/hues";
import { t } from "../lib/i18n";
import SidebarTip from "./SidebarTip.vue";
import type { PageName } from "../lib/types";

const props = defineProps<{ page: PageName; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName] }>();

const LEARN_PAGES: readonly PageName[] = ["learn", "mentor", "grammar", "expressions", "pick", "videos", "articles", "talk", "mistakes"];

// Every Learn mode sits under the one Learn entry.
function active(itemPage: PageName): boolean {
  return (
    itemPage === props.page ||
    (itemPage === "learn" && LEARN_PAGES.includes(props.page)) ||
    (itemPage === "dictionary" && props.page === "ask")
  );
}

// A plain click switches the view in place; modified clicks (new tab, etc.) keep normal link behaviour.
function onClick(event: MouseEvent, target: PageName): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  emit("navigate", target);
}

const items = [
  { page: "translate", href: "/translate/", label: "web.nav.translate", icon: Languages, hue: "blue" },
  { page: "dictionary", href: "/dictionary/", label: "web.nav.dictionary", icon: BookOpen, hue: "yellow" },
  { page: "review", href: "/review/", label: "web.nav.review", icon: GraduationCap, hue: "green" },
  { page: "learn", href: "/learn/", label: "web.nav.learn", icon: Sparkles, hue: "violet" },
  { page: "progress", href: "/progress/", label: "web.nav.progress", icon: TrendingUp, hue: "red" },
] as const;
</script>
