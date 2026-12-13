<template>
  <BottomSheet :open="installGuide.open && steps.length > 0" @close="closeInstallGuide('later')">
    <template #title>{{ t("web.pwa.installTitle") }}</template>

    <div class="flex items-start gap-3">
      <img src="/icon-192.png" alt="" class="size-12 shrink-0 rounded-xl" />
      <p class="min-w-0 text-sm text-ink-muted">{{ t("web.pwa.installText") }}</p>
    </div>

    <StepProgress v-if="steps.length > 1" class="mt-6" :current="index + 1" :total="steps.length" />

    <div v-if="step" class="mt-4 flex min-h-24 items-start gap-4">
      <span class="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary-soft-fg" aria-hidden="true">
        <component :is="ICONS[step.icon]" class="size-7" />
      </span>
      <h3 ref="heading" tabindex="-1" class="min-w-0 text-xl font-semibold outline-none">{{ t(step.text) }}</h3>
    </div>

    <button v-if="installGuide.auto" type="button" class="filter-reset -ml-3 mt-2" @click="closeInstallGuide('never')">
      {{ t("web.install.never") }}
    </button>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button v-if="index === 0" type="button" class="btn-secondary" @click="closeInstallGuide('later')">{{ t("web.install.later") }}</button>
        <button v-else type="button" class="btn-secondary" @click="go(index - 1)">{{ t("web.welcome.back") }}</button>

        <button v-if="kind === 'prompt'" type="button" class="btn-primary" @click="install">
          <Download class="size-5" aria-hidden="true" />{{ t("web.pwa.installButton") }}
        </button>
        <button v-else-if="index < steps.length - 1" type="button" class="btn-primary" @click="go(index + 1)">{{ t("web.welcome.next") }}</button>
        <button v-else type="button" class="btn-primary" @click="closeInstallGuide('done')">{{ t("web.install.done") }}</button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import {
  AppWindowMac,
  CircleCheck,
  Compass,
  Download,
  Ellipsis,
  EllipsisVertical,
  ExternalLink,
  Globe,
  Menu,
  Share,
  SquarePlus,
} from "lucide-vue-next";
import { type Component, computed, nextTick, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { type GuideIcon, guideSteps } from "../lib/install-guide";
import { closeInstallGuide, currentGuideKind, installGuide, promptInstall } from "../lib/pwa-runtime";
import { toast } from "../lib/toast";
import BottomSheet from "./BottomSheet.vue";
import StepProgress from "./StepProgress.vue";

// Each icon is the button the learner has to find in their own browser.
const ICONS: Record<GuideIcon, Component> = {
  download: Download,
  share: Share,
  dots: EllipsisVertical,
  "dots-row": Ellipsis,
  lines: Menu,
  plus: SquarePlus,
  check: CircleCheck,
  "menu-bar": AppWindowMac,
  open: ExternalLink,
  browser: Globe,
  compass: Compass,
};

const kind = computed(currentGuideKind);
const steps = computed(() => guideSteps(kind.value));
const index = ref(0);
const step = computed(() => steps.value[index.value] ?? null);
const heading = ref<HTMLElement | null>(null);

async function go(next: number): Promise<void> {
  index.value = next;
  // The step's text replaces the old one in place: focus follows it so a screen reader reads it out.
  await nextTick();
  heading.value?.focus();
}

watch(
  () => installGuide.value.open,
  (open) => {
    if (open) index.value = 0;
  },
);

async function install(): Promise<void> {
  const accepted = await promptInstall();
  closeInstallGuide(accepted ? "done" : "later");
  if (accepted) toast(t("web.pwa.installed"));
}
</script>
