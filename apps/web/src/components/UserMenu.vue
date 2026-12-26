<template>
  <div class="p-3">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        :aria-label="[name, planName, t('web.nav.more')].filter(Boolean).join('. ')"
        :class="[
          'group flex w-full items-center text-left transition-colors hover:bg-sidebar-hover data-[state=open]:bg-sidebar-hover',
          // Folded, the button is a ring around the avatar: side padding there pushed the monster off centre.
          collapsed ? 'h-11 justify-center rounded-full' : 'min-h-12 gap-3 rounded-2xl px-2 py-1.5',
          active ? 'bg-sidebar-active' : '',
        ]"
      >
        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-surface">
          <MonsterFigure class="size-7" />
        </span>
        <span class="sb-label min-w-0 flex-1">
          <span class="block break-words text-sm font-semibold text-sidebar-fg">{{ name }}</span>
          <!-- Its height is kept while the plan is not known yet, so the name does not jump. -->
          <span class="block min-h-5 truncate text-sm text-sidebar-muted">{{ planName }}</span>
        </span>
        <Ellipsis class="sb-label size-5 shrink-0 text-sidebar-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          :side="collapsed ? 'right' : 'top'"
          align="start"
          :side-offset="8"
          class="z-50 w-[var(--reka-dropdown-menu-trigger-width)] min-w-52 menu p-1"
        >
          <!-- Not on phones: their browsers take no extensions from this store. -->
          <DropdownMenuItem v-if="EXTENSION_STORE_URL" :class="[menuItem, 'max-md:hidden']" @select="emit('navigate', 'extension')">
            <Puzzle class="size-4" aria-hidden="true" />{{ t("web.extension.title") }}
          </DropdownMenuItem>
          <DropdownMenuItem v-if="installable" :class="menuItem" @select="install">
            <Download class="size-4" aria-hidden="true" />{{ t("web.pwa.installTitle") }}
          </DropdownMenuItem>
          <DropdownMenuItem :class="menuItem" @select="emit('navigate', 'promo')">
            <TicketPercent class="size-4" aria-hidden="true" />{{ t("web.promo.title") }}
          </DropdownMenuItem>
          <DropdownMenuItem :class="menuItem" @select="report">
            <MessageSquarePlus class="size-4" aria-hidden="true" />{{ t("web.report.title") }}
          </DropdownMenuItem>
          <DropdownMenuItem :class="menuItem" @select="emit('navigate', 'disclaimer')">
            <Info class="size-4" aria-hidden="true" />{{ t("web.disclaimer.title") }}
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
import { Download, Ellipsis, Info, LogOut, MessageSquarePlus, Puzzle, TicketPercent } from "lucide-vue-next";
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
import { installApp } from "../lib/install-app";
import { loadMe, me, planName } from "../lib/me-store";
import { t } from "../lib/i18n";
import { currentGuideKind } from "../lib/pwa-runtime";
import { reportOpen } from "../lib/report-form";
import type { PageName } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";

defineProps<{ active: boolean; collapsed?: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName]; close: [] }>();

const menuItem = "menu-item";

// No "@": the username is a Telegram handle or, for a Google sign-up, a first name. Telegram may have none, hence the nickname.
const name = computed(() => me.value?.username || me.value?.profile?.nickname || "Polyglot Monster");
const installable = computed(() => currentGuideKind() !== "none");

// The phone's drawer closes first, or what opens next would stand behind it.
function install(): void {
  emit("close");
  void installApp();
}

function report(): void {
  emit("close");
  reportOpen.value = true;
}

onMounted(() => void loadMe());
</script>
