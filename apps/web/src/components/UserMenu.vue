<template>
  <div class="p-3">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        :aria-label="news ? `${name}. ${t('web.friends.news', { n: news })}` : collapsed ? name : undefined"
        :class="[
          'group flex w-full items-center text-left transition-colors hover:bg-sidebar-hover data-[state=open]:bg-sidebar-hover',
          // Folded, the button is a ring around the avatar: side padding there pushed the monster off centre.
          collapsed ? 'h-11 justify-center rounded-full' : 'min-h-12 gap-3 rounded-2xl px-2 py-1.5',
          active ? 'bg-sidebar-active' : '',
        ]"
      >
        <span class="relative grid size-10 shrink-0 place-items-center rounded-full bg-surface">
          <MonsterFigure class="size-7" />
          <span v-if="news" class="absolute right-0 top-0 size-2.5 rounded-full bg-primary ring-2 ring-sidebar" aria-hidden="true" />
        </span>
        <span class="sb-label min-w-0 flex-1">
          <span class="block break-words text-sm font-semibold text-sidebar-fg">{{ name }}</span>
          <span class="block truncate text-sm text-sidebar-muted">{{ plan }}</span>
        </span>
        <ChevronsUpDown class="sb-label size-4 shrink-0 text-sidebar-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          :side="collapsed ? 'right' : 'top'"
          align="start"
          :side-offset="8"
          class="z-50 w-[var(--reka-dropdown-menu-trigger-width)] min-w-52 menu p-1"
        >
          <DropdownMenuItem :class="menuItem" @select="emit('navigate', 'monster')">
            <Smile class="size-4" aria-hidden="true" />{{ t("web.monster.title") }}
          </DropdownMenuItem>
          <DropdownMenuItem :class="menuItem" @select="emit('navigate', 'friends')">
            <Users class="size-4" aria-hidden="true" />{{ t("web.friends.title") }}
            <span v-if="news" class="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-sm font-semibold text-primary-fg">
              <span aria-hidden="true">{{ news }}</span><span class="sr-only">{{ t("web.friends.news", { n: news }) }}</span>
            </span>
          </DropdownMenuItem>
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
import { ChevronsUpDown, Gem, LogOut, Puzzle, Settings, Smile, Users } from "lucide-vue-next";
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
import MonsterFigure from "./MonsterFigure.vue";

defineProps<{ active: boolean; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName] }>();

const menuItem = "menu-item";

// No "@": the username is a Telegram handle or, for a Google sign-up, a first name. Telegram may have none, hence the nickname.
const name = computed(() => me.value?.username || me.value?.profile?.nickname || "Polyglot Monster");
const news = computed(() => (me.value?.friendRequests ?? 0) + (me.value?.newWords ?? 0) + (me.value?.dictionaryInvites ?? 0));
const plan = computed(() => {
  const value = me.value?.plan ?? "free";
  return value.charAt(0).toUpperCase() + value.slice(1);
});

onMounted(() => void loadMe());
</script>
