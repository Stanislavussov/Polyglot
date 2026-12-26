<template>
  <section class="min-w-0">
    <template v-if="sendTo !== null">
      <BackLink :href="friendPage(state)" :label="friendName ?? t('web.friends.title')" />
      <h1 class="page-title mt-2">{{ t("web.friends.sendWord") }}</h1>
    </template>
    <h1 v-else class="page-title">{{ t("web.dictionary.title") }}</h1>

    <!-- Phones: the list menu and the filter and sort icons share one row, so the search below gets the full width. -->
    <div ref="toolbar" class="scroll-mt-20 md:scroll-mt-6">
      <div class="mt-4 flex items-center gap-2">
        <DictionarySwitcher
          v-if="dictionaries.length > 0"
          class="min-w-0 flex-1"
          :dictionaries="dictionaries"
          :current-id="data?.dictionary.id ?? dictionaryId"
          @select="list.select"
          :manageable="sendTo === null"
          @changed="list.dictionariesChanged"
          @add-words="addingWords = true"
          @people="peopleOpen = true"
        />
        <div v-else class="flex-1" />
        <PopoverRoot v-model:open="filtersOpen">
          <PopoverTrigger
            class="btn-secondary relative min-h-12 w-12 shrink-0 px-0"
            :aria-label="filterButtonLabel"
            :title="filterButtonLabel"
          >
            <SlidersHorizontal class="size-5" aria-hidden="true" />
            <span
              v-if="activeCount > 0"
              class="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-sm font-semibold text-primary-fg"
              aria-hidden="true"
            >{{ activeCount }}</span>
          </PopoverTrigger>
          <PopoverPortal v-if="isDesktop">
            <PopoverContent
              align="end"
              :side-offset="8"
              class="z-30 w-80 menu p-4"
            >
              <DictionaryFilters :model-value="filters" :active-count="activeCount" @update="list.setFilter" @reset="list.resetFilters" />
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>
        <button
          type="button"
          class="btn-secondary min-h-12 w-12 shrink-0 px-0"
          :aria-label="`${t('web.dictionary.sort')}: ${t(currentSort.label)}`"
          :title="`${t('web.dictionary.sort')}: ${t(currentSort.label)}`"
          @click="list.toggleSort"
        >
          <component :is="currentSort.icon" class="size-5" aria-hidden="true" />
        </button>
      </div>
      <div class="mt-3">
        <label class="sr-only" for="dictionary-search">{{ t("web.dictionary.search") }}</label>
        <div class="relative min-w-0 flex-1">
          <Search class="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            id="dictionary-search"
            ref="searchInput"
            v-model="query"
            type="search"
            maxlength="100"
            class="field min-h-12 text-ellipsis pl-10 pr-3"
            :placeholder="t(isDesktop ? 'web.dictionary.searchHint' : 'web.dictionary.search')"
          />
        </div>
      </div>
    </div>

    <TeamCover v-if="data?.cover && sendTo === null" :cover="data.cover" class="mt-4" />

    <AddWordsSheet
      v-if="data && !data.dictionary.isDefault"
      :open="addingWords"
      :dictionary-id="data.dictionary.id"
      :others="others"
      @close="addingWords = false"
      @added="list.wordsAdded"
    />
    <DictionaryPeopleSheet
      v-if="data && !data.dictionary.isDefault"
      :open="peopleOpen"
      :dictionary-id="data.dictionary.id"
      :team-days="teamDays"
      @close="peopleOpen = false"
      @shared="list.loadDictionaries"
    />

    <BottomSheet :open="!isDesktop && filtersOpen" @close="filtersOpen = false">
      <template #title>{{ t("web.dictionary.filters") }}</template>
      <DictionaryFilters :model-value="filters" :active-count="activeCount" :inline-reset="false" @update="list.setFilter" @reset="list.resetFilters" />
      <!-- Choices apply at once; the main button confirms and closes, as a phone's filter sheet is expected to. -->
      <template #footer>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="btn-secondary py-3" :disabled="activeCount === 0" @click="list.resetFilters">
            {{ t("web.dictionary.filterReset") }}
          </button>
          <button type="button" class="btn-primary py-3" @click="filtersOpen = false">{{ t("web.dictionary.filterApply") }}</button>
        </div>
      </template>
    </BottomSheet>

    <ul v-if="activeChips.length > 0" class="mt-3 flex flex-wrap gap-3" :aria-label="t('web.dictionary.activeFilters')">
      <li v-for="chip in activeChips" :key="chip.key">
        <button
          type="button"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-sm font-medium text-primary-soft-fg hover:opacity-80"
          :aria-label="t('web.dictionary.removeFilter', { filter: chip.label })"
          @click="list.setFilter(chip.key, '')"
        >
          {{ chip.label }}<X class="size-4" aria-hidden="true" />
        </button>
      </li>
    </ul>

    <!-- Above the list: under twenty rows the learner never saw what their tap did. -->
    <p v-if="notice" role="status" class="mt-4 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t(notice) }}</p>
    <p v-if="placed" role="status" class="mt-4 rounded-2xl bg-surface-muted px-4 py-3 text-sm">{{ placed }}</p>
    <p v-if="actionFailed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>

    <p v-if="failed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="loading && !data" class="card mt-6"><MonsterLoader :label="t('web.common.loading')" /></div>
    <div v-else-if="data && data.items.length === 0" class="mt-6">
      <p class="text-sm text-ink-muted">{{ filtersActive ? t("web.dictionary.emptyFiltered") : t(isShared(state) ? "web.shared.empty" : "web.dictionary.empty") }}</p>
      <button v-if="filtersActive" type="button" class="btn-secondary mt-3" @click="list.resetFilters">{{ t("web.dictionary.filterReset") }}</button>
      <button v-else-if="canAddWords(state)" type="button" class="btn-primary mt-3" @click="addingWords = true">
        <Plus class="size-5" aria-hidden="true" />{{ t("web.dictionaries.addWords") }}
      </button>
    </div>

    <ul v-if="data && data.items.length > 0" class="mt-3 space-y-3" :aria-busy="loading">
      <DictionaryRow
        v-for="item in data.items"
        :key="item.id"
        :item="item"
        :removed="removed.has(item.id)"
        :busy="busy.has(item.id)"
        :others="others"
        :audio="data.audio"
        :choosing="sendTo !== null"
        @send="list.send(item)"
        @details="list.openEntry(item.id)"
        @notice="list.showNotice"
        @remove="remove(item)"
        @undo="undo(item)"
        @copy="list.copy(item)"
        @place="(to, move) => list.place(item, to, move)"
      />
    </ul>

    <EntryDetailDialog :entry-id="openId" :fallback="openItem" :audio="data?.audio ?? 'off'" @close="list.closeEntry" />

    <nav v-if="data && pages > 1" class="mt-6 flex items-center justify-between gap-3">
      <button type="button" class="btn-secondary px-3 sm:px-5" :disabled="page <= 1" @click="list.turnPage(-1)">
        <ChevronLeft class="size-4" aria-hidden="true" /><span class="sr-only sm:not-sr-only">{{ t("web.dictionary.previous") }}</span>
      </button>
      <span class="min-w-0 whitespace-nowrap text-center text-sm text-ink-muted">{{ t("web.dictionary.page", { page, pages }) }}</span>
      <button type="button" class="btn-secondary px-3 sm:px-5" :disabled="page >= pages" @click="list.turnPage(1)">
        <span class="sr-only sm:not-sr-only">{{ t("web.dictionary.next") }}</span><ChevronRight class="size-4" aria-hidden="true" />
      </button>
    </nav>
  </section>
</template>

<script setup lang="ts">
import { ArrowDownAZ, ChevronLeft, ChevronRight, Clock, Plus, Search, SlidersHorizontal, X } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  activeFilters,
  canAddWords,
  createDictionary,
  dictionarySearch,
  dictionaryViewIn,
  friendPage,
  isShared,
  otherDictionaries,
  pageCount,
} from "../client/dictionary";
import type { DictionaryItem } from "../lib/types";
import { t } from "../vue/i18n";
import { scrollToBlock } from "../vue/scroll-to-block";
import { useMainInput } from "../vue/use-main-input";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { useStore } from "../vue/use-store";
import AddWordsSheet from "./AddWordsSheet.vue";
import BackLink from "./BackLink.vue";
import BottomSheet from "./BottomSheet.vue";
import DictionaryFilters from "./DictionaryFilters.vue";
import DictionaryPeopleSheet from "./DictionaryPeopleSheet.vue";
import DictionaryRow from "./DictionaryRow.vue";
import DictionarySwitcher from "./DictionarySwitcher.vue";
import EntryDetailDialog from "./EntryDetailDialog.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TeamCover from "./TeamCover.vue";

const SHEET_EXIT_MS = 260;

const list = useScreen(createDictionary, dictionaryViewIn(window.location.search));
const state = useStore(list);
const { actionFailed, busy, data, dictionaries, dictionaryId, failed, filters, friendName, loading, notice, openId, page, placed, removed, sendTo } =
  fieldsOf(list);

const query = computed({ get: () => state.value.query, set: list.search });
const currentSort = computed(() =>
  state.value.sort === "alpha"
    ? { label: "web.dictionary.sortAlpha", icon: ArrowDownAZ }
    : { label: "web.dictionary.sortRecent", icon: Clock },
);
const activeChips = computed(() => activeFilters(state.value).map(({ key, label }) => ({ key, label: t(label) })));
const activeCount = computed(() => activeChips.value.length);
const filtersActive = computed(() => activeCount.value > 0);
const filterButtonLabel = computed(() =>
  activeCount.value > 0 ? t("web.dictionary.filtersActive", { count: activeCount.value }) : t("web.dictionary.filters"),
);
const others = computed(() => otherDictionaries(state.value));
const pages = computed(() => pageCount(state.value));
const teamDays = computed(() => data.value?.cover?.teamDays ?? 0);
const openItem = computed(() => data.value?.items.find((item) => item.id === openId.value) ?? null);

const filtersOpen = ref(false);
const peopleOpen = ref(false);
const addingWords = ref(false);

const toolbar = ref<HTMLElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);
const { focus: focusSearch } = useMainInput(() => searchInput.value);

// The popover only fits wide screens; below sm the same filters open as a bottom sheet.
const desktopQuery = window.matchMedia("(min-width: 640px)");
const isDesktop = ref(desktopQuery.matches);
const onViewportChange = (event: MediaQueryListEvent): void => {
  isDesktop.value = event.matches;
};
desktopQuery.addEventListener("change", onViewportChange);
onBeforeUnmount(() => desktopQuery.removeEventListener("change", onViewportChange));

async function remove(item: DictionaryItem): Promise<void> {
  await list.remove(item);
  focusSearch();
}
async function undo(item: DictionaryItem): Promise<void> {
  await list.undo(item);
  focusSearch();
}

watch(
  () => state.value.turned,
  () => {
    void scrollToBlock(() => toolbar.value);
    focusSearch();
  },
);
watch(filtersOpen, (open) => {
  if (!open) focusSearch(SHEET_EXIT_MS);
});
watch(openId, (id) => {
  if (id === null) focusSearch(SHEET_EXIT_MS);
});
watch(
  () => dictionarySearch(state.value),
  (search) => window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}`),
);

onMounted(list.start);
</script>
