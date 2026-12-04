<template>
  <!-- One quiet button with the card's meaning; the other meanings wait in its popover, so a many-meaning word
       does not push the translation down. Each meaning reads in every card language: the hint in the word's own
       language on top, its translations in one line under it. -->
  <div v-if="senses && current && senses.items.length > 1" class="stream-in">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        class="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-surface-muted pl-3 pr-2 text-left text-sm transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60"
        :aria-label="`${t('web.translate.senses')}: ${spoken(current)}`"
        :title="t('web.translate.senses')"
        :disabled="disabled"
      >
        <!-- One language only, the learner's own: a long phrase leaves no room for more, and the card below has the rest. -->
        <span class="truncate font-semibold">{{ current.labels[preview] }}</span>
        <span class="shrink-0 text-ink-muted">+{{ senses.items.length - 1 }}</span>
        <ChevronDown class="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <!-- The bottom padding keeps the list clear of the phone's dock; a list taller than the room scrolls. -->
        <DropdownMenuContent
          align="start"
          :side-offset="8"
          :collision-padding="{ top: 16, right: 16, left: 16, bottom: 104 }"
          :class="[MENU, 'max-h-[var(--reka-dropdown-menu-content-available-height)] max-w-[calc(100vw-2rem)] overflow-y-auto']"
        >
          <DropdownMenuLabel class="px-3 pb-1 pt-2 text-sm text-ink-muted">{{ t("web.translate.otherSenses") }}</DropdownMenuLabel>
          <!-- Only the other meanings: the card's own is already on the button and in the card below. -->
          <DropdownMenuItem
              v-for="sense in alternatives"
              :key="sense.anchor"
              class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm outline-none data-[highlighted]:bg-surface-muted"
              @select="choose(sense.anchor)"
            >
              <span class="min-w-0 flex-1">
                <!-- Flags sit by the first line: a long label wraps, and a centred flag then floats between lines. -->
                <span class="flex items-start gap-1 font-semibold"><LangFlag class="mt-0.5" :code="source" />{{ sense.labels[source] }}</span>
                <span class="flex flex-wrap gap-x-3 text-ink-muted">
                  <span v-for="lang in others" :key="lang" class="inline-flex items-start gap-1"><LangFlag class="mt-0.5" :code="lang" />{{ sense.labels[lang] }}</span>
                </span>
              </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed } from "vue";
import { MENU } from "../lib/action-bar";
import { t } from "../lib/i18n";
import { previewLang } from "../lib/sense-preview";
import { settings } from "../lib/settings-store";
import type { TranslateSense, TranslateSenses } from "../lib/types";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{ senses: TranslateSenses | null | undefined; disabled?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string] }>();
// The server lists the card's own meaning first.
const current = computed(() => props.senses?.items[0]);
const alternatives = computed(() => props.senses?.items.slice(1) ?? []);
const source = computed(() => props.senses?.langs[0] ?? "");
const others = computed(() => props.senses?.langs.slice(1) ?? []);
const preview = computed(() => previewLang(props.senses?.langs ?? [], settings.value?.nativeLang));

const spoken = (sense: TranslateSense) => props.senses?.langs.map((lang) => sense.labels[lang]).join(", ") ?? "";

function choose(anchor: string): void {
  emit("pick", anchor);
}
</script>
