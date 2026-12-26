<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    aria-label="Main pages"
  >
    <div class="grid h-14 grid-cols-5">
      <a v-for="tab in PHONE_TABS" :key="tab.page.href" :href="tab.page.href" :aria-current="tab.page.href === current ? 'page' : undefined" :class="[TAB, tab.page.href === current ? 'text-indigo-700' : 'text-gray-600']">
        <component :is="tab.page.icon" class="size-5" aria-hidden="true" />
        {{ tab.label }}
      </a>
      <button type="button" :class="TAB" class="text-gray-600" @click="searchOpen = true">
        <Search class="size-5" aria-hidden="true" />
        Search
      </button>
      <button type="button" :class="TAB" class="text-gray-600" aria-haspopup="dialog" :aria-expanded="menuOpen" @click="menuOpen = true">
        <Menu class="size-5" aria-hidden="true" />
        Menu
      </button>
    </div>
  </nav>

  <aside class="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white pl-[env(safe-area-inset-left)] lg:sticky lg:top-0 lg:flex lg:h-dvh">
    <a href="/" class="mx-3 mt-4 rounded px-3 text-lg font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">Polyglot Admin</a>
    <button
      type="button"
      class="mx-3 mt-3 flex h-9 items-center gap-2 rounded-md border border-gray-300 px-3 text-sm text-gray-600 transition-colors hover:border-gray-400 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      @click="searchOpen = true"
    >
      <Search class="size-4" aria-hidden="true" />
      Search
      <kbd v-if="shortcut" class="ml-auto font-sans text-xs text-gray-500">{{ shortcut }}</kbd>
    </button>
    <div ref="menu" class="min-h-0 flex-1 overflow-y-auto px-3 py-3">
      <PanelMenu :path="path" />
    </div>
    <SignOutButton class="border-t border-gray-200 px-3 py-2" />
  </aside>

  <DialogRoot v-model:open="menuOpen">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-gray-900/40 lg:hidden" />
      <DialogContent
        class="fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-2rem)] flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl focus:outline-none lg:hidden"
        :aria-describedby="undefined"
      >
        <div class="flex h-14 shrink-0 items-center justify-between border-b border-gray-200 pl-4 pr-2">
          <DialogTitle class="font-semibold text-gray-900">Menu</DialogTitle>
          <DialogClose class="flex size-11 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500" aria-label="Close the menu"><X class="size-5" aria-hidden="true" /></DialogClose>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2"><PanelMenu :path="path" /><SignOutButton class="mt-2 border-t border-gray-200 pt-1" /></div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>

  <GlobalSearch v-model:open="searchOpen" />
</template>

<script setup lang="ts">
import { Menu, Search, X } from "lucide-vue-next";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { PHONE_TABS, placeOf } from "../lib/navigation";
import GlobalSearch from "./GlobalSearch.vue";
import PanelMenu from "./PanelMenu.vue";
import SignOutButton from "./SignOutButton.vue";

const props = defineProps<{ path: string }>();
const current = computed(() => placeOf(props.path)?.page.href ?? null);

const TAB =
  "flex flex-col items-center justify-center gap-0.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500";

const menuOpen = ref(false);
const searchOpen = ref(false);
const menu = ref<HTMLElement | null>(null);
/** Known only in the browser: the server cannot tell a Mac. */
const shortcut = ref("");

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

function onKey(event: KeyboardEvent): void {
  // By the key's place: on a Russian layout the same key types "л".
  const chord = event.code === "KeyK" && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey;
  if (!chord && (event.key !== "/" || typing(event.target))) return;
  // Another window is open on top; the search would cover a form that is being filled in.
  if (!searchOpen.value && document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
  event.preventDefault();
  searchOpen.value = true;
}

onMounted(() => {
  shortcut.value = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";
  document.addEventListener("keydown", onKey);
  menu.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
});
onBeforeUnmount(() => document.removeEventListener("keydown", onKey));
</script>
