<template>
  <header class="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-gray-200 bg-white px-2 md:hidden">
    <button type="button" :class="ICON_BUTTON" aria-label="Menu" :aria-expanded="menuOpen" @click="menuOpen = true">
      <Menu class="size-5" aria-hidden="true" />
    </button>
    <a href="/" class="rounded px-1 font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">Polyglot Admin</a>
    <button type="button" :class="ICON_BUTTON" class="ml-auto" aria-label="Search" @click="searchOpen = true">
      <Search class="size-5" aria-hidden="true" />
    </button>
  </header>

  <aside class="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white md:sticky md:top-0 md:flex md:h-screen">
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
      <DialogOverlay class="fixed inset-0 z-40 bg-gray-900/40 md:hidden" />
      <DialogContent
        class="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl focus:outline-none md:hidden"
        :aria-describedby="undefined"
      >
        <div class="flex h-14 shrink-0 items-center justify-between border-b border-gray-200 pl-6 pr-2">
          <DialogTitle class="font-semibold text-gray-900">Menu</DialogTitle>
          <DialogClose :class="ICON_BUTTON" aria-label="Close the menu"><X class="size-5" aria-hidden="true" /></DialogClose>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"><PanelMenu :path="path" /></div>
        <SignOutButton class="border-t border-gray-200 px-3 py-2" />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>

  <GlobalSearch v-model:open="searchOpen" />
</template>

<script setup lang="ts">
import { Menu, Search, X } from "lucide-vue-next";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { onBeforeUnmount, onMounted, ref } from "vue";
import GlobalSearch from "./GlobalSearch.vue";
import PanelMenu from "./PanelMenu.vue";
import SignOutButton from "./SignOutButton.vue";

defineProps<{ path: string }>();

const ICON_BUTTON =
  "flex size-11 shrink-0 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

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
