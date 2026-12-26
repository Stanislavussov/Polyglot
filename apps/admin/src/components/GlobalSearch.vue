<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-gray-900/40" />
      <DialogContent
        class="fixed inset-x-2 top-2 z-50 mx-auto flex max-h-[calc(100dvh-1rem)] max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl focus:outline-none sm:top-[10vh] sm:max-h-[75vh]"
        :aria-describedby="undefined"
        @close-auto-focus="leaving && $event.preventDefault()"
      >
        <DialogTitle class="sr-only">Search the panel</DialogTitle>
        <div class="flex items-center gap-3 border-b border-gray-200 px-4">
          <Search class="size-5 shrink-0 text-gray-500" aria-hidden="true" />
          <input
            v-model="query"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-autocomplete="list"
            :aria-activedescendant="active?.id"
            aria-label="Features, pages and settings"
            placeholder="Features, pages and settings"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="go"
            class="h-14 min-w-0 flex-1 bg-transparent text-base text-gray-900 placeholder:text-gray-500 focus:outline-none"
            @keydown="onKey"
          />
          <DialogClose
            class="flex size-10 shrink-0 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            aria-label="Close the search"
          >
            <X class="size-5" aria-hidden="true" />
          </DialogClose>
        </div>

        <div id="search-results" role="listbox" aria-label="Results" class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          <div v-for="group in groups" :key="group.name" role="group" :aria-label="group.name" class="mb-2 last:mb-0">
            <p class="px-3 pb-1 pt-2 text-xs font-medium text-gray-500" aria-hidden="true">{{ group.name }}</p>
            <a
              v-for="entry in group.entries"
              :id="entry.id"
              :key="entry.id"
              :href="entry.href"
              role="option"
              tabindex="-1"
              :aria-selected="entry.id === active?.id"
              class="flex items-start gap-3 rounded-lg px-3 py-2"
              :class="entry.id === active?.id && 'bg-indigo-50'"
              @mousemove="activeId = entry.id"
              @click="go(entry, $event)"
            >
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-baseline gap-x-2">
                  <span class="text-sm font-medium text-gray-900">{{ entry.name }}</span>
                  <span v-if="entry.where" class="text-xs text-gray-600">{{ entry.where }}</span>
                </span>
                <span class="block text-sm text-gray-600">{{ entry.about }}</span>
                <span v-if="entry.by" class="block text-xs text-gray-600">Includes: {{ entry.by }}</span>
              </span>
              <span
                v-if="entry.badge"
                class="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium"
                :class="entry.badge === 'Off' ? 'bg-gray-200 text-gray-800' : 'bg-indigo-100 text-indigo-800'"
              >
                {{ entry.badge }}
              </span>
            </a>
          </div>
        </div>

        <p class="border-t border-gray-200 px-5 py-2.5 text-xs text-gray-600" role="status">{{ status }}</p>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { Search, X } from "lucide-vue-next";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { computed, nextTick, ref, watch } from "vue";
import { featureList } from "../lib/api";
import { featureEntries, type SearchEntry, search } from "../lib/search";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const query = ref("");
const activeId = ref<string | null>(null);
const features = ref<SearchEntry[] | null>(null);
const failed = ref(false);
/** A result was chosen: the focus goes to it, not back to the search button. */
const leaving = ref(false);

const groups = computed(() => search(query.value, features.value ?? []));
const entries = computed(() => groups.value.flatMap((group) => group.entries));
const active = computed(() => entries.value.find(({ id }) => id === activeId.value) ?? entries.value[0]);

const status = computed(() => {
  if (failed.value) return "The list of features did not load. Pages and settings can still be found.";
  if (!features.value) return "Loading the features…";
  if (query.value.trim() === "") return `${features.value.length} features can be found here, in English or in Russian.`;
  const count = entries.value.length;
  return count === 0 ? "Nothing found. Try another word." : `${count} found`;
});

async function loadFeatures(): Promise<void> {
  failed.value = false;
  try {
    features.value = featureEntries(await featureList.get());
  } catch {
    failed.value = true;
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    query.value = "";
    leaving.value = false;
    // Every time: a feature may have been switched on this page since the last search.
    void loadFeatures();
  },
);

watch(query, () => {
  activeId.value = null;
  document.getElementById("search-results")?.scrollTo({ top: 0 });
});

function move(step: number): void {
  const at = entries.value.findIndex(({ id }) => id === active.value?.id);
  const next = entries.value[(at + step + entries.value.length) % entries.value.length];
  if (!next) return;
  activeId.value = next.id;
  void nextTick(() => document.getElementById(next.id)?.scrollIntoView({ block: "nearest" }));
}

function onKey(event: KeyboardEvent): void {
  if (event.isComposing) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    move(event.key === "ArrowDown" ? 1 : -1);
  } else if (event.key === "Enter" && active.value) {
    event.preventDefault();
    // The link's own click, so that Ctrl and ⌘ open a new tab as they do with a mouse.
    document
      .getElementById(active.value.id)
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: event.ctrlKey, metaKey: event.metaKey }));
  }
}

function go(entry: SearchEntry, event: MouseEvent): void {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  leaving.value = true;
  emit("update:open", false);
  // The address does not change, so the browser would tell the page nothing.
  if (new URL(entry.href, location.href).href === location.href) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
}
</script>
