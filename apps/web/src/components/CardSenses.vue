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
        <span class="truncate"><span class="font-semibold">{{ current.labels[source] }}</span> · {{ others.map((lang) => current.labels[lang]).join(" · ") }}</span>
        <span class="shrink-0 text-ink-muted">+{{ senses.items.length - 1 }}</span>
        <ChevronDown class="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent align="start" :side-offset="8" :collision-padding="16" :class="[MENU, 'max-w-[calc(100vw-2rem)]']">
          <DropdownMenuLabel class="px-3 pb-1 pt-2 text-sm text-ink-muted">{{ t("web.translate.senses") }}</DropdownMenuLabel>
          <DropdownMenuRadioGroup :model-value="current.anchor" @update:model-value="choose">
            <DropdownMenuRadioItem
              v-for="(sense, index) in senses.items"
              :key="sense.anchor"
              :value="sense.anchor"
              class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm outline-none data-[highlighted]:bg-surface-muted"
            >
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-1 font-semibold"><LangFlag :code="source" />{{ sense.labels[source] }}</span>
                <span class="flex flex-wrap gap-x-3 text-ink-muted">
                  <span v-for="lang in others" :key="lang" class="inline-flex items-center gap-1"><LangFlag :code="lang" />{{ sense.labels[lang] }}</span>
                </span>
              </span>
              <!-- The plan does not include re-runs: the lock says so before the tap, a toast after it — nothing shifts. -->
              <Lock v-if="locked && index !== 0" class="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <DropdownMenuItemIndicator class="shrink-0"><Check class="size-4 text-primary" aria-hidden="true" /></DropdownMenuItemIndicator>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>

<script setup lang="ts">
import { Check, ChevronDown, Lock } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed } from "vue";
import { MENU } from "../lib/action-bar";
import { t } from "../lib/i18n";
import { toast } from "../lib/toast";
import type { TranslateSense, TranslateSenses } from "../lib/types";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{ senses: TranslateSenses | null | undefined; disabled?: boolean; locked?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string] }>();
// The server lists the card's own meaning first.
const current = computed(() => props.senses?.items[0]);
const source = computed(() => props.senses?.langs[0] ?? "");
const others = computed(() => props.senses?.langs.slice(1) ?? []);

const spoken = (sense: TranslateSense) => props.senses?.langs.map((lang) => sense.labels[lang]).join(", ") ?? "";

function choose(value: unknown): void {
  if (typeof value !== "string" || value === current.value?.anchor) return;
  if (props.locked) toast(t("web.explore.lockedHint"));
  else emit("pick", value);
}
</script>
