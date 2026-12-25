<template>
  <!-- The five things a learner reaches for most, one tap away under the thumb: M3's navigation bar, an icon in a pill over its name. -->
  <nav :aria-label="t('web.nav.quick')">
    <!-- touch-none: the browser would take a sideways slide as a pan and cancel it; the bar has nothing to scroll.
         No callout: a held thumb would open the iOS link preview instead of sliding on. -->
    <ul
      ref="bar"
      class="flex h-16 touch-none select-none items-center px-1 [-webkit-touch-callout:none]"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="endScrub"
      @touchend="onTouchEnd"
      @touchstart.passive="ticker.begin()"
      @touchmove.passive="ticker.flush()"
    >
      <!-- Each as wide as its name plus an equal share of the rest: five equal columns cut the longer names off. -->
      <li v-for="(item, index) in ITEMS" :key="item.page" class="min-w-0 flex-auto">
        <component
          :is="item.href ? 'a' : 'button'"
          v-bind="item.href ? { href: item.href } : { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': learnOpen }"
          :aria-current="current === item.page ? (item.href ? 'page' : 'true') : undefined"
          draggable="false"
          :class="[
            'group flex h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold',
            lit === index ? 'text-ink' : 'text-ink-muted',
          ]"
          @click="onClick($event, item)"
        >
          <span
            :class="[
              'grid h-8 w-14 max-[359px]:w-12 place-items-center rounded-full transition-[background-color,color,transform] duration-150 motion-reduce:transition-none',
              lit === index ? HUE_SOFT[item.hue] : [HUE_ICON[item.hue], '[@media(hover:hover)]:group-hover:bg-surface-muted'],
              item.lead && lit !== index && 'ring-1 ring-inset ring-hue-blue/40',
              pressed === index && 'scale-110',
            ]"
          >
            <component :is="item.icon" class="size-6" aria-hidden="true" />
          </span>
          <!-- On the narrowest phones the German names fill the bar: tighter letters keep a gap between them. -->
          <span class="max-w-full truncate max-[359px]:tracking-tighter">{{ t(item.label) }}</span>
        </component>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { BookOpen, Gamepad2, GraduationCap, Languages, Sparkles } from "lucide-vue-next";
import { computed, ref, useTemplateRef } from "vue";
import { dockSlotAt, scrubTicks } from "../lib/dock-scrub";
import { createGestureTicker } from "../lib/gesture-ticker";
import { haptic } from "../lib/haptics";
import { HUE_ICON, HUE_SOFT, type Hue } from "../lib/hues";
import { t } from "../lib/i18n";
import { isPlainClick } from "../lib/navigation";
import { type QuickTarget, quickTargetFor } from "../lib/mobile-dock";
import type { PageName } from "../lib/types";

const props = defineProps<{ page: PageName; learnOpen: boolean }>();
const emit = defineEmits<{ navigate: [page: PageName]; learn: [] }>();

const current = computed(() => quickTargetFor(props.page));

interface Item {
  page: QuickTarget;
  /** None for Activities: it opens the sheet of modes over the page instead of leaving it. */
  href?: string;
  label: string;
  icon: typeof Languages;
  hue: Hue;
  /** The app's main action: its icon keeps a thin outline while another page is open. */
  lead?: boolean;
}

const ITEMS: readonly Item[] = [
  { page: "review", href: "/review/", label: "web.nav.review", icon: GraduationCap, hue: "green" },
  { page: "dictionary", href: "/dictionary/", label: "web.nav.dictionary", icon: BookOpen, hue: "yellow" },
  { page: "translate", href: "/translate/", label: "web.nav.translate", icon: Languages, hue: "blue", lead: true },
  { page: "games", href: "/learn/games/", label: "web.learn.hub.group.play", icon: Gamepad2, hue: "red" },
  { page: "learn", label: "web.nav.learn", icon: Sparkles, hue: "violet" },
];

// Where the Vibration API exists a tick plays at once; on iOS it waits for a moment that counts as a gesture.
const ticker = createGestureTicker(() => haptic("tick"), {
  immediate: typeof navigator !== "undefined" && typeof navigator.vibrate === "function",
});

const bar = useTemplateRef<HTMLUListElement>("bar");
// The button under a sliding thumb lights up in place of the current page, so the learner sees where letting go lands.
const pressed = ref<number | null>(null);
const scrubbing = ref(false);
// Dragged off into the page, the current one stays lit: letting go there changes nothing.
const lit = computed(() =>
  scrubbing.value && pressed.value !== null ? pressed.value : ITEMS.findIndex((item) => item.page === current.value),
);

// The browser still fires a click on the button the thumb first touched after the release; the slide already
// navigated, so that click must not send the learner back. A keyboard press much later is a real click.
const CLICK_AFTER_SLIDE_MS = 600;
let swallowClickUntil = 0;

function slotFor(event: PointerEvent): number | null {
  if (!bar.value) return null;
  const rights = Array.from(bar.value.children, (button) => button.getBoundingClientRect().right);
  return dockSlotAt({ x: event.clientX, y: event.clientY }, { top: bar.value.getBoundingClientRect().top, rights });
}

function onPointerDown(event: PointerEvent): void {
  // A mouse keeps plain link behaviour; only a finger or a pen slides along the bar.
  if (event.pointerType === "mouse" || !event.isPrimary) return;
  scrubbing.value = true;
  pressed.value = slotFor(event);
}

function onPointerMove(event: PointerEvent): void {
  if (!scrubbing.value || !event.isPrimary) return;
  const next = slotFor(event);
  if (scrubTicks(pressed.value, next)) ticker.request();
  pressed.value = next;
}

function onPointerUp(event: PointerEvent): void {
  if (!scrubbing.value || !event.isPrimary) return;
  const target = slotFor(event);
  endScrub();
  swallowClickUntil = performance.now() + CLICK_AFTER_SLIDE_MS;
  const item = target === null ? undefined : ITEMS[target];
  if (!item) return;
  haptic("tap");
  openedByTouch = !item.href;
  open(item);
}

function open(item: Item): void {
  if (item.href) emit("navigate", item.page);
  else emit("learn");
}

// The sheet slides in under the thumb that opened it: without this the tap's own click could land on one of its modes.
let openedByTouch = false;
function onTouchEnd(event: TouchEvent): void {
  if (openedByTouch && event.cancelable) event.preventDefault();
  openedByTouch = false;
}

function endScrub(): void {
  ticker.end();
  scrubbing.value = false;
  pressed.value = null;
}

// A plain tap switches the view in place; modified clicks keep normal link behaviour.
function onClick(event: MouseEvent, item: Item): void {
  if (performance.now() < swallowClickUntil) {
    swallowClickUntil = 0;
    event.preventDefault();
    return;
  }
  if (item.href && !isPlainClick(event)) return;
  event.preventDefault();
  open(item);
}
</script>
