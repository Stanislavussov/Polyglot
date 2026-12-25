<template>
  <nav :class="['flex flex-col px-3 pb-4', collapsed ? 'pt-4' : 'pt-1']" aria-label="Polyglot Monster">
    <section v-for="(group, index) in groups" :key="group.key" :aria-labelledby="`${menuId}-${group.key}`">
      <!-- Folded there is no room for words: a line parts the groups, and the heading stays for screen readers. -->
      <h2 :id="`${menuId}-${group.key}`" :class="collapsed ? 'sr-only' : 'px-3 pb-1 pt-3 text-sm font-semibold text-sidebar-muted'">{{ t(group.label) }}</h2>
      <ul :class="['flex flex-col md:gap-1 md:[@media(max-height:800px)]:gap-0', collapsed && index > 0 && 'mt-3 border-t border-line pt-3']">
      <li v-for="item in group.items" :key="item.page">
        <SidebarTip :text="t(item.label)" :collapsed="collapsed">
          <a
            :href="item.href"
            :aria-label="nameOf(item)"
            :aria-current="isInMenuItem(item.page, page) ? 'page' : undefined"
            :class="[
              MENU_LINE,
              isInMenuItem(item.page, page) ? HUE_SOFT[item.hue] : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg',
            ]"
            @click="onClick($event, item.page)"
          >
            <span class="relative mx-px shrink-0">
              <component :is="item.icon" :class="['size-[22px]', HUE_ICON[item.hue]]" aria-hidden="true" />
              <NewsBadge v-if="collapsed && newsOf(item.page)" class="-top-2" />
            </span>
            <span :class="['sb-label min-w-0 truncate', isInMenuItem(item.page, page) && 'text-sidebar-fg']">{{ t(item.label) }}</span>
            <span v-if="item.page === 'plan'" class="sb-label ml-auto shrink-0 font-medium">{{ plan }}</span>
            <span
              v-if="newsOf(item.page)"
              class="sb-label ml-auto grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-primary-fg"
              aria-hidden="true"
            >
              {{ newsLabel(friendNews) }}
            </span>
          </a>
        </SidebarTip>
      </li>
      <li v-if="group.key === 'account' && me?.adminPanelUrl">
        <SidebarTip :text="t('web.nav.admin')" :collapsed="collapsed">
          <a
            :href="me.adminPanelUrl"
            target="_blank"
            rel="noopener"
            :aria-label="t('web.nav.admin')"
            :class="[MENU_LINE, 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg']"
          >
            <ShieldUser :class="['mx-px size-[22px] shrink-0', HUE_ICON.violet]" aria-hidden="true" />
            <span class="sb-label min-w-0 truncate">{{ t("web.nav.admin") }}</span>
            <ExternalLink class="sb-label ml-auto size-4 shrink-0" aria-hidden="true" />
          </a>
        </SidebarTip>
      </li>
      </ul>
    </section>
  </nav>
</template>

<script setup lang="ts">
import { ExternalLink, ShieldUser } from "lucide-vue-next";
import { computed, useId } from "vue";
import { friendNews, newsLabel } from "../lib/friend-news";
import { HUE_ICON, HUE_SOFT } from "../lib/hues";
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { isInMenuItem, menuGroups } from "../lib/nav-menu";
import { isPlainClick } from "../lib/navigation";
import type { PageName } from "../lib/types";
import NewsBadge from "./NewsBadge.vue";
import SidebarTip from "./SidebarTip.vue";

defineProps<{ page: PageName; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName] }>();

// A phone and a laptop's window are low: the last group must not end up under the fold.
const MENU_LINE =
  "flex min-h-11 items-center gap-3 rounded-full px-3 text-sm font-semibold transition-colors md:min-h-12 md:[@media(max-height:800px)]:min-h-10";

const groups = computed(() => menuGroups(me.value?.features.progress !== false));
const menuId = useId();
const plan = computed(() => {
  const value = me.value?.plan ?? "free";
  return value.charAt(0).toUpperCase() + value.slice(1);
});

const newsOf = (page: PageName): number => (page === "friends" ? friendNews.value : 0);

// Always said: a folded menu shows no label, and the count alone is only a number.
function nameOf(item: { page: PageName; label: string }): string {
  const news = newsOf(item.page);
  return news ? `${t(item.label)}. ${t("web.friends.news", { n: news })}` : t(item.label);
}

function onClick(event: MouseEvent, target: PageName): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("navigate", target);
}
</script>
