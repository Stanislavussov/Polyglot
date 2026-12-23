<template>
  <nav class="flex flex-col gap-1 px-3 py-4" aria-label="Polyglot Monster">
    <SidebarTip v-for="item in items" :key="item.page" :text="t(item.label)" :collapsed="collapsed">
    <a
      :href="item.href"
      :aria-label="collapsed ? t(item.label) : undefined"
      :aria-current="active(item.page) ? 'page' : undefined"
      @click="onClick($event, item.page)"
      :class="[
        'flex min-h-12 items-center gap-3 rounded-full px-3 text-sm font-semibold transition-colors',
        active(item.page) ? HUE_SOFT[item.hue] : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg',
      ]"
    >
      <component :is="item.icon" :class="['mx-px size-[22px] shrink-0', HUE_ICON[item.hue]]" aria-hidden="true" />
      <span :class="['sb-label truncate whitespace-nowrap', active(item.page) && 'text-sidebar-fg']">{{ t(item.label) }}</span>
    </a>
    </SidebarTip>
  </nav>
</template>

<script setup lang="ts">
import { BookOpen, Gem, GraduationCap, Languages, Settings, Sparkles, TrendingUp } from "lucide-vue-next";
import { computed } from "vue";
import { HUE_ICON, HUE_SOFT } from "../lib/hues";
import { t } from "../lib/i18n";
import { isLearnPage } from "../lib/learn-modes";
import { QUICK_TARGETS } from "../lib/mobile-dock";
import { isPlainClick } from "../lib/navigation";
import SidebarTip from "./SidebarTip.vue";
import { me } from "../lib/me-store";
import type { PageName } from "../lib/types";
import type { Hue } from "../lib/hues";

// `phone`: the drawer beside the dock, which already holds Translate, Dictionary, Review and Learn.
const props = defineProps<{ page: PageName; collapsed?: boolean; phone?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName] }>();

// Every Learn mode sits under the one Learn entry.
function active(itemPage: PageName): boolean {
  return (
    itemPage === props.page ||
    (itemPage === "learn" && isLearnPage(props.page)) ||
    (itemPage === "dictionary" && props.page === "ask")
  );
}

function onClick(event: MouseEvent, target: PageName): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("navigate", target);
}

interface Item {
  page: PageName;
  href: string;
  label: string;
  icon: typeof Languages;
  hue: Hue;
}

const ALL: readonly Item[] = [
  { page: "translate", href: "/translate/", label: "web.nav.translate", icon: Languages, hue: "blue" },
  { page: "dictionary", href: "/dictionary/", label: "web.nav.dictionary", icon: BookOpen, hue: "yellow" },
  { page: "review", href: "/review/", label: "web.nav.review", icon: GraduationCap, hue: "green" },
  { page: "learn", href: "/learn/", label: "web.nav.learn", icon: Sparkles, hue: "violet" },
  { page: "progress", href: "/progress/", label: "web.nav.progress", icon: TrendingUp, hue: "red" },
];
const ACCOUNT: readonly Item[] = [
  { page: "plan", href: "/plan/", label: "web.nav.plan", icon: Gem, hue: "yellow" },
  { page: "settings", href: "/settings/", label: "web.nav.settings", icon: Settings, hue: "blue" },
];
const IN_DOCK: readonly PageName[] = QUICK_TARGETS;

// Progress leaves the menu while the feature is off: it only opened a page saying "not available".
const items = computed(() =>
  [...ALL.filter((item) => !props.phone || !IN_DOCK.includes(item.page)), ...(props.phone ? ACCOUNT : [])].filter(
    (item) => item.page !== "progress" || me.value?.features.progress !== false,
  ),
);
</script>
