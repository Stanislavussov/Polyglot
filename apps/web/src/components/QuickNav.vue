<template>
  <!-- The four things a learner reaches for most, one tap away under the thumb. Icons only: the panel stays quiet. -->
  <nav :aria-label="t('web.nav.quick')">
    <ul class="grid h-14 grid-cols-4 items-center gap-1 px-2">
      <li v-for="item in ITEMS" :key="item.page">
        <a
          :href="item.href"
          :aria-label="t(item.label)"
          :title="t(item.label)"
          :aria-current="current === item.page ? 'page' : undefined"
          :class="[
            'mx-auto grid h-11 w-16 place-items-center rounded-full transition-colors',
            current === item.page ? HUE_SOLID[item.hue] : [HUE_ICON[item.hue], 'hover:bg-surface-muted'],
          ]"
          @click="onClick($event, item.page)"
        >
          <component :is="item.icon" class="size-6" aria-hidden="true" />
        </a>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { BookOpen, GraduationCap, Languages, MessageSquareQuote } from "lucide-vue-next";
import { computed } from "vue";
import { HUE_ICON, HUE_SOLID, type Hue } from "../lib/hues";
import { t } from "../lib/i18n";
import { type QuickTarget, quickTargetFor } from "../lib/mobile-dock";
import type { PageName } from "../lib/types";

const props = defineProps<{ page: PageName }>();
const emit = defineEmits<{ navigate: [page: PageName] }>();

const current = computed(() => quickTargetFor(props.page));

const ITEMS: readonly { page: QuickTarget; href: string; label: string; icon: typeof Languages; hue: Hue }[] = [
  { page: "translate", href: "/translate/", label: "web.nav.translate", icon: Languages, hue: "blue" },
  { page: "dictionary", href: "/dictionary/", label: "web.nav.dictionary", icon: BookOpen, hue: "yellow" },
  { page: "review", href: "/review/", label: "web.nav.review", icon: GraduationCap, hue: "green" },
  { page: "expressions", href: "/learn/expressions/", label: "web.learn.expressions", icon: MessageSquareQuote, hue: "violet" },
];

// A plain tap switches the view in place; modified clicks keep normal link behaviour.
function onClick(event: MouseEvent, target: PageName): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  emit("navigate", target);
}
</script>
