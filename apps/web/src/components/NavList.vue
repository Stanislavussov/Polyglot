<template>
  <nav :class="['flex flex-col px-3 pb-4', collapsed ? 'pt-4' : 'pt-1']" aria-label="Polyglot Monster">
    <section v-for="(group, index) in groups" :key="group.key" :aria-labelledby="`${menuId}-${group.key}`">
      <!-- Folded there is no room for words: a line parts the groups, and the heading stays for screen readers. -->
      <h2 :id="`${menuId}-${group.key}`" :class="collapsed ? 'sr-only' : 'px-3 pb-1 pt-3 text-sm font-semibold text-sidebar-muted'">{{ t(group.label) }}</h2>
      <ul :class="['flex flex-col md:gap-1 md:[@media(max-height:800px)]:gap-0', collapsed && index > 0 && 'mt-3 border-t border-line pt-3']">
      <li v-for="item in group.items" :key="item.page">
        <div class="relative">
          <SidebarTip :text="t(item.label)" :collapsed="collapsed">
            <a
              :href="item.href"
              :aria-label="nameOf(item)"
              :aria-current="isInMenuItem(item.page, page) ? 'page' : undefined"
              :class="[
                'flex min-h-11 items-center gap-3 rounded-full px-3 text-sm font-semibold transition-colors md:min-h-12',
                // A phone and a laptop's window are low: the last group must not end up under the fold.
                'md:[@media(max-height:800px)]:min-h-10',
                isInMenuItem(item.page, page) ? HUE_SOFT[item.hue] : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg',
                item.page === 'learn' && !collapsed && 'pr-12',
              ]"
              @click="onClick($event, item.page)"
            >
              <span class="relative mx-px shrink-0">
                <component :is="item.icon" :class="['size-[22px]', HUE_ICON[item.hue]]" aria-hidden="true" />
                <NewsDot v-if="collapsed && newsOf(item.page)" class="-right-1 -top-1" />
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
          <!-- Beside the link, not in it: the name opens the Learn page, the arrow the list right here. -->
          <button
            v-if="item.page === 'learn' && !collapsed"
            type="button"
            class="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg"
            :aria-label="t('web.learn.title')"
            :aria-expanded="learnOpen"
            :aria-controls="modesId"
            @click="learnOpen = !learnOpen"
          >
            <ChevronRight :class="['size-5 transition-transform', learnOpen && 'rotate-90']" aria-hidden="true" />
          </button>
        </div>
        <ul v-if="item.page === 'learn' && !collapsed" v-show="learnOpen" :id="modesId" class="mt-1 flex flex-col">
          <li v-for="mode in modes" :key="mode.page">
            <a
              :href="mode.href"
              :aria-current="mode.page === page ? 'page' : undefined"
              :class="[
                'flex min-h-11 items-center gap-3 rounded-full py-1 pl-7 pr-3 text-sm font-medium transition-colors hover:bg-sidebar-hover hover:text-sidebar-fg',
                mode.page === page ? 'text-sidebar-fg' : 'text-sidebar-muted',
              ]"
              @click="onMode($event, mode)"
            >
              <component :is="mode.icon" :class="['size-5 shrink-0', HUE_ICON[mode.hue]]" aria-hidden="true" />
              <span class="min-w-0 flex-1 break-words">{{ t(`web.learn.hub.${mode.page}.title`) }}</span>
              <PaidBadge v-if="needsPlan(mode.feature)" />
              <Check v-if="mode.page === page" class="size-5 shrink-0" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </li>
      </ul>
    </section>
  </nav>
</template>

<script setup lang="ts">
import { Check, ChevronRight } from "lucide-vue-next";
import { computed, ref, useId } from "vue";
import { friendNews, newsLabel } from "../lib/friend-news";
import { HUE_ICON, HUE_SOFT } from "../lib/hues";
import { t } from "../lib/i18n";
import { type LearnMode, learnModes } from "../lib/learn-modes";
import { me } from "../lib/me-store";
import { isInMenuItem, menuGroups } from "../lib/nav-menu";
import { isPlainClick } from "../lib/navigation";
import { needsPlan, showPlansFor } from "../lib/paid-features";
import type { PageName } from "../lib/types";
import { useLearnFeatures } from "../lib/use-learn-features";
import NewsDot from "./NewsDot.vue";
import PaidBadge from "./PaidBadge.vue";
import SidebarTip from "./SidebarTip.vue";

defineProps<{ page: PageName; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName]; close: [] }>();

const groups = computed(() => menuGroups(me.value?.features.progress !== false));
const features = useLearnFeatures();
const modes = computed(() => learnModes(features.value).flatMap((group) => group.modes));
const learnOpen = ref(false);
const modesId = useId();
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

function onMode(event: MouseEvent, mode: LearnMode): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  const locked = needsPlan(mode.feature);
  if (!locked) return emit("navigate", mode.page);
  // The drawer closes first, or the plans would open behind it.
  emit("close");
  showPlansFor(locked);
}
</script>
