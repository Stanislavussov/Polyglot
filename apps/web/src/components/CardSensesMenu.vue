<template>
  <!-- A submenu of the card's menu, not a control on the card: the meanings the model offered wait here, and a pick
       re-runs the card for that meaning straight away. Each reads in every card language: the hint in the word's
       own language on top, its translations in one line under it. -->
  <DropdownMenuSub v-if="alternatives.length > 0">
    <DropdownMenuSubTrigger :class="MENU_ITEM" :disabled="disabled">
      <RefreshCw class="size-4 text-hue-green" aria-hidden="true" />{{ t("web.translate.otherSenses") }}
      <ChevronRight class="ml-auto size-4" aria-hidden="true" />
    </DropdownMenuSubTrigger>
    <DropdownMenuPortal>
      <!-- The bottom padding keeps the list clear of the phone's dock; a list taller than the room scrolls. -->
      <DropdownMenuSubContent
        :side-offset="6"
        :collision-padding="{ top: 16, right: 16, left: 16, bottom: 104 }"
        :class="[MENU, 'max-h-[var(--reka-dropdown-menu-content-available-height)] max-w-[calc(100vw-2rem)] overflow-y-auto']"
      >
        <DropdownMenuItem
          v-for="sense in alternatives"
          :key="sense.anchor"
          class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm outline-none data-[highlighted]:bg-surface-muted"
          @select="emit('pick', sense.anchor)"
        >
          <span class="min-w-0 flex-1">
            <!-- Flags sit by the first line: a long label wraps, and a centred flag then floats between lines. -->
            <span class="flex items-start gap-1 font-semibold"><LangFlag class="mt-0.5" :code="source" />{{ sense.labels[source] }}</span>
            <span class="flex flex-wrap gap-x-3 text-ink-muted">
              <span v-for="lang in others" :key="lang" class="inline-flex items-start gap-1"><LangFlag class="mt-0.5" :code="lang" />{{ sense.labels[lang] }}</span>
            </span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuPortal>
  </DropdownMenuSub>
</template>

<script setup lang="ts">
import { ChevronRight, RefreshCw } from "lucide-vue-next";
import { DropdownMenuItem, DropdownMenuPortal, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "reka-ui";
import { computed } from "vue";
import { MENU, MENU_ITEM } from "../lib/action-bar";
import { t } from "../lib/i18n";
import type { TranslateSenses } from "../lib/types";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{ senses: TranslateSenses | null | undefined; disabled?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string] }>();
// The server lists the card's own meaning first; the menu offers only the others.
const alternatives = computed(() => props.senses?.items.slice(1) ?? []);
const source = computed(() => props.senses?.langs[0] ?? "");
const others = computed(() => props.senses?.langs.slice(1) ?? []);
</script>
