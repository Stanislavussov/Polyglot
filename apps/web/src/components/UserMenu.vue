<template>
  <div class="border-t border-sidebar-hover p-3">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        :aria-label="collapsed ? name : undefined"
        :class="[
          'group flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition-colors hover:bg-sidebar-hover data-[state=open]:bg-sidebar-hover',
          active ? 'bg-sidebar-active' : '',
        ]"
      >
        <span class="grid size-9 shrink-0 place-items-center rounded-full bg-accent font-display text-sm font-extrabold text-accent-fg" aria-hidden="true">
          {{ initial }}
        </span>
        <span class="sb-label min-w-0 flex-1">
          <span class="block truncate text-sm font-semibold text-sidebar-fg">{{ name }}</span>
          <span class="block truncate text-sm text-sidebar-muted">{{ plan }}</span>
        </span>
        <ChevronsUpDown class="sb-label size-4 shrink-0 text-sidebar-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          :side="collapsed ? 'right' : 'top'"
          align="start"
          :side-offset="8"
          class="z-50 w-[var(--reka-dropdown-menu-trigger-width)] min-w-52 rounded-2xl border border-line bg-surface p-1.5 shadow-soft"
        >
          <DropdownMenuItem :class="menuItem" @select="emit('navigate', 'plan')">
            <Gem class="size-4" aria-hidden="true" />{{ t("web.nav.plan") }}
          </DropdownMenuItem>
          <DropdownMenuItem :class="menuItem" @select="emit('navigate', 'settings')">
            <Settings class="size-4" aria-hidden="true" />{{ t("web.nav.settings") }}
          </DropdownMenuItem>
          <!-- Not on phones: their browsers take no extensions from this store. -->
          <DropdownMenuItem v-if="EXTENSION_STORE_URL" :class="[menuItem, 'max-md:hidden']" @select="emit('navigate', 'extension')">
            <Puzzle class="size-4" aria-hidden="true" />{{ t("web.extension.title") }}
          </DropdownMenuItem>
          <DropdownMenuSeparator class="my-1 h-px bg-line" />
          <DropdownMenuItem :class="menuItem" @select="signOut">
            <LogOut class="size-4" aria-hidden="true" />{{ t("web.nav.signOut") }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>

<script setup lang="ts">
import { signOut } from "../lib/sign-out";
import { ChevronsUpDown, Gem, LogOut, Puzzle, Settings } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed, onMounted } from "vue";
import { EXTENSION_STORE_URL } from "../lib/extension-store";
import { loadMe, me } from "../lib/me-store";
import { t } from "../lib/i18n";
import type { PageName } from "../lib/types";

defineProps<{ active: boolean; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName] }>();

const menuItem =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink outline-none data-[highlighted]:bg-surface-muted";

const name = computed(() => (me.value?.username ? `@${me.value.username}` : "Polyglot Monster"));
const initial = computed(() => (me.value?.username ?? "P").charAt(0).toUpperCase());
const plan = computed(() => {
  const value = me.value?.plan ?? "free";
  return value.charAt(0).toUpperCase() + value.slice(1);
});

onMounted(() => void loadMe());
</script>
