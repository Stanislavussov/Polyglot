<template>
  <LangBadge v-if="studied.length < 2 && !compact" :code="code" />
  <span v-else-if="studied.length < 2" class="inline-flex h-9 shrink-0 items-center">
    <LangFlag class="!size-5 sm:hidden" :code="code" /><span class="sr-only sm:hidden">{{ languageName(code) }}</span>
    <LangBadge class="max-sm:!hidden" :code="code" />
  </span>
  <DropdownMenuRoot v-else>
    <!-- The badge itself opens the list, so choosing a language takes no extra row above the board. -->
    <DropdownMenuTrigger
      class="state-layer relative -mr-2 inline-flex min-w-0 max-w-full items-center gap-1 rounded-[1.125rem] px-2 after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']"
      :aria-label="`${t('web.games.language')}: ${nameOf(code)}`"
      :title="t('web.games.language')"
    >
      <span v-if="code === ALL_LANGUAGES" class="inline-flex h-9 min-w-0 items-center gap-2 text-sm font-medium">
        <Shuffle class="size-5 shrink-0" aria-hidden="true" /><span :class="['truncate', { 'max-sm:hidden': compact }]">{{ nameOf(code) }}</span>
      </span>
      <span v-else-if="compact" class="inline-flex h-9 items-center sm:hidden"><LangFlag class="!size-5" :code="code" /></span>
      <LangBadge v-if="code !== ALL_LANGUAGES" :code="code" :class="['min-w-0 !shrink', { 'max-sm:!hidden': compact }]" /><ChevronDown class="size-4 shrink-0" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="end" :side-offset="6" :collision-padding="16" :class="MENU" @close-auto-focus="onClose">
        <DropdownMenuRadioGroup :model-value="code">
          <DropdownMenuRadioItem v-for="option in options" :key="option" :value="option" :class="MENU_ITEM" @select="pick(option)">
            <Shuffle v-if="option === ALL_LANGUAGES" class="size-4 shrink-0" aria-hidden="true" /><LangFlag v-else :code="option" />
            <span class="min-w-0 flex-1 break-words">{{ nameOf(option) }}</span>
            <Check :class="['size-4 shrink-0', option !== code && 'invisible']" aria-hidden="true" />
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup lang="ts">
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { Check, ChevronDown, Shuffle } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed } from "vue";
import { MENU, MENU_ITEM } from "../lib/action-bar";
import { t } from "../lib/i18n";
import { languageName, settings } from "../lib/settings-store";
import LangBadge from "./LangBadge.vue";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{
  /** A studied language, or `ALL_LANGUAGES`. */
  code: string;
  /** Only the flag on a phone: beside the progress of a game its name took a line of its own from the board. */
  compact?: boolean;
}>();
const emit = defineEmits<{ pick: [code: string] }>();

const studied = computed(() => settings.value?.learningLangs ?? []);
const options = computed(() => [...studied.value, ALL_LANGUAGES]);
const nameOf = (code: string): string => (code === ALL_LANGUAGES ? t("web.feed.allLangs") : languageName(code));
let picked = false;

function pick(code: string): void {
  if (code === props.code) return;
  picked = true;
  emit("pick", code);
}

// A new language deals a new game and the page moves focus to it; the menu must not take it back.
function onClose(event: Event): void {
  if (picked) event.preventDefault();
  picked = false;
}
</script>
