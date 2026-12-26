<template>
  <!-- Tall until the sections arrive, so that what stands below does not jump. -->
  <section :class="['card mt-6 space-y-6', sections.length === 0 && !failed && 'min-h-dvh']" aria-labelledby="lookup-title">
    <div>
      <h2 id="lookup-title" class="text-xl font-semibold">{{ t("web.lookup.title") }}</h2>
      <p class="mt-1 text-sm text-ink-muted">{{ t("web.lookup.hint") }}</p>
    </div>

    <template v-if="sections.length > 0">
      <ol ref="list" class="divide-y divide-line">
        <li v-for="(section, index) in sections" :key="section.id" class="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
          <div class="min-w-0 flex-1 basis-40">
            <label class="block text-base font-semibold" :for="`lookup-${section.id}`">{{ name(section.id) }}</label>
            <p class="text-sm text-ink-muted">{{ t(`web.lookup.describe.${section.id}`) }}</p>
            <!-- The one section a plan sells carries its feature's own id. -->
            <button
              v-if="locked.includes(section.id) && isPaidFeatureId(section.id)"
              type="button"
              class="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline underline-offset-2"
              @click="showPlansFor(section.id)"
            >
              <Gem class="size-4 shrink-0" aria-hidden="true" />{{ t("web.explore.locked") }}
            </button>
          </div>
          <div class="flex shrink-0 gap-3">
            <button
              v-for="step in STEPS"
              :key="step.key"
              type="button"
              class="btn-icon"
              :data-move="`${section.id}-${step.key}`"
              :disabled="!sections[index + step.by]"
              :aria-label="t(`web.lookup.${step.key}`, { name: name(section.id) })"
              :title="t(`web.lookup.${step.key}`, { name: name(section.id) })"
              @click="move(index, step)"
            >
              <component :is="step.icon" class="size-5" aria-hidden="true" />
            </button>
          </div>
          <div class="w-full sm:w-52">
            <AppSelect :id="`lookup-${section.id}`" v-model="section.mode" :options="modes" @update:model-value="edited" />
          </div>
        </li>
      </ol>
      <p class="sr-only" role="status">{{ moved }}</p>

      <div :class="['flex flex-wrap items-center gap-3', { 'block-action': touched }]">
        <p v-if="failed" role="alert" class="w-full rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
        <button type="button" class="btn-primary" :disabled="busy" @click="save">{{ t("web.common.save") }}</button>
        <span v-if="saved" role="status" class="text-sm text-primary-soft-fg">{{ t("web.common.saved") }}</span>
      </div>
    </template>
    <p v-else-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
  </section>
</template>

<script setup lang="ts">
import { isPaidFeatureId } from "@polyglot/core/paid-features";
import { ArrowDown, ArrowUp, Gem } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { showPlansFor } from "../vue/paid-features";
import type { LookupSectionMode, LookupSections } from "../lib/types";
import AppSelect from "./AppSelect.vue";

const STEPS = [
  { key: "up", by: -1, icon: ArrowUp },
  { key: "down", by: 1, icon: ArrowDown },
] as const;
const MODES: LookupSectionMode[] = ["auto", "tap", "off"];
const modes = computed(() => MODES.map((mode) => ({ value: mode, label: t(`web.lookup.mode.${mode}`) })));

const sections = ref<LookupSections["sections"]>([]);
const locked = ref<string[]>([]);
const list = ref<HTMLElement | null>(null);
const moved = ref("");
const busy = ref(false);
const saved = ref(false);
/** Save floats from the first change on: before it there is nothing to save. */
const touched = ref(false);
function edited(): void {
  touched.value = true;
  saved.value = false;
}
const failed = ref(false);

const name = (id: string) => t(`web.lookup.section.${id}`);

function adopt(next: LookupSections): void {
  sections.value = next.sections;
  locked.value = next.locked;
}

async function move(index: number, step: (typeof STEPS)[number]): Promise<void> {
  const [section] = sections.value.splice(index, 1);
  if (!section) return;
  sections.value.splice(index + step.by, 0, section);
  edited();
  moved.value = t("web.lookup.position", {
    name: name(section.id),
    position: index + step.by + 1,
    total: sections.value.length,
  });
  await nextTick();
  // The moved row loses focus, and at either end its button is disabled: stay on the row, on the button that still works.
  const buttons = [step, ...STEPS].map(({ key }) =>
    list.value?.querySelector<HTMLButtonElement>(`[data-move="${section.id}-${key}"]:not(:disabled)`),
  );
  buttons.find((button) => button)?.focus();
}

async function save(): Promise<void> {
  busy.value = true;
  saved.value = false;
  failed.value = false;
  try {
    adopt(await api.saveLookupSections(sections.value));
    saved.value = true;
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  try {
    adopt(await api.lookupSections());
  } catch {
    failed.value = true;
  }
});
</script>
