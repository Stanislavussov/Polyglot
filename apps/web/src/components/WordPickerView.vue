<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.learn.pick") }}</h1>

    <MonsterLoader v-if="loading" compact :label="t('web.common.loading')" />
    <p v-else-if="noLanguage" class="card text-base">{{ t("web.learn.pick.noLanguage") }}</p>
    <p v-else-if="presets.length === 0 && !set" class="card text-base">{{ t("web.learn.pick.noPresets") }}</p>

    <template v-else-if="!set && !busy">
      <p class="text-base text-ink-muted">{{ empty ? t("web.learn.pick.nothingNew") : t("web.learn.pick.intro") }}</p>
      <!-- The language comes first and stays in view: asked after the tap, it opened below the list, off-screen on a phone. -->
      <div v-if="langs.length > 1">
        <label class="mb-1 block text-sm font-medium" for="pick-lang">{{ t("web.learn.pick.chooseLang") }}</label>
        <AppSelect id="pick-lang" v-model="lang" :options="langs.map((option) => ({ value: option.code, label: option.name, lang: option.code }))" />
      </div>
      <ul class="grid gap-3 sm:grid-cols-2">
        <li v-for="preset in shownPresets" :key="preset.id">
          <button type="button" class="card flex min-h-16 w-full items-center gap-3 text-left text-xl font-semibold state-layer" @click="generate(preset.id)">
            <span class="text-2xl" aria-hidden="true">{{ preset.emoji }}</span>{{ preset.title }}
          </button>
        </li>
      </ul>
    </template>

    <MonsterLoader v-if="busy" compact :label="t('web.learn.pick.generating')" />
    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <section v-if="set && !busy" class="space-y-4" aria-live="polite">
      <h2 class="text-2xl font-semibold">{{ set.run.emoji }} {{ set.run.title }}</h2>
      <ul class="space-y-3">
        <li v-for="item in set.items" :key="item.id">
          <PickItemCard
            :item="item"
            :lang="set.run.lang.code"
            :native-lang="nativeLang"
            :audio="set.audio"
            :state="saveState(item)"
            :pending="savingIds.has(item.id)"
            @save="save(item)"
            @remove="setSaved(item, false)"
            @restore="setSaved(item, true)"
            @notice="(key) => toast(t(key))"
          />
        </li>
      </ul>
      <!-- Right-handed thumb zone: the main action, more words, sits last on the right. -->
      <div class="flex justify-end gap-2 max-md:contents">
        <button type="button" class="btn-secondary max-md:mt-4 max-md:w-full" @click="set = null">{{ t("web.learn.pick.otherTopics") }}</button>
        <div class="block-action flex justify-end gap-2 max-md:mt-4">
          <button type="button" class="btn-secondary" :disabled="set.items.every((item) => saveState(item) === 'saved')" @click="saveAll">
            {{ t("web.learn.pick.saveAll") }}
          </button>
          <button type="button" class="btn-primary" @click="generate(set.run.presetId)">{{ t("web.learn.pick.more") }}</button>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { computed, onMounted, ref } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { markStep } from "../lib/first-steps";
import { practiceStep } from "../lib/practice-log";
import { type LangOption, learnApi, type PickedSet, type PickItem, type PickPreset } from "../lib/learn-api";
import type { SaveState } from "../lib/save-button";
import { settings } from "../lib/settings-store";
import { toast } from "../lib/toast";
import AppSelect from "./AppSelect.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PickItemCard from "./PickItemCard.vue";

const loading = ref(true);
const noLanguage = ref(false);
const presets = ref<PickPreset[]>([]);
const lang = ref<string | undefined>(undefined);
const set = ref<PickedSet | null>(null);
const busy = ref(false);
const empty = ref(false);
const savingIds = ref(new Set<number>());
// Removed from the dictionary while on screen: the item keeps its entry, so Save restores it.
const removedIds = ref(new Set<number>());
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);

const nativeLang = computed(() => settings.value?.nativeLang ?? "");

const langs = computed<LangOption[]>(() => {
  const seen = new Map<string, LangOption>();
  for (const preset of presets.value) for (const option of preset.langs) if (!seen.has(option.code)) seen.set(option.code, option);
  return [...seen.values()];
});

const shownPresets = computed(() => presets.value.filter((preset) => preset.langs.some((option) => option.code === lang.value)));

function keepLangValid(): void {
  if (!langs.value.some((option) => option.code === lang.value)) lang.value = langs.value[0]?.code;
}

async function generate(presetId: number | null): Promise<void> {
  const code = set.value?.run.lang.code ?? lang.value;
  if (presetId === null || !code) return;
  busy.value = true;
  limit.value = null;
  errorKey.value = null;
  practiceStep("pick", "started");
  try {
    const outcome = await learnApi.pickSet(presetId, code);
    if (outcome.status === "empty") {
      empty.value = true;
      set.value = null;
      presets.value = outcome.others;
      keepLangValid();
    } else {
      empty.value = false;
      set.value = { audio: outcome.audio, run: outcome.run, items: outcome.items };
      practiceStep("pick", "finished");
      markStep("picked");
    }
  } catch (err) {
    if (err instanceof ApiError && err.code === "limit")
      limit.value = { reason: err.body.reason as "plan" | "daily_ceiling", resetAt: err.body.resetAt };
    else if (err instanceof ApiError && err.code === "preset_gone") errorKey.value = "web.learn.pick.presetGone";
    else errorKey.value = "web.learn.pick.failed";
  } finally {
    busy.value = false;
  }
}

function saveState(item: PickItem): SaveState {
  if (removedIds.value.has(item.id)) return "removed";
  return item.saved ? "saved" : "unsaved";
}

function toggled(ids: Set<number>, id: number, on: boolean): Set<number> {
  const next = new Set(ids);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}

// Same as the translate card: one button that turns into its opposite, and a toast after every change.
async function withPending(item: PickItem, action: () => Promise<void>): Promise<void> {
  if (savingIds.value.has(item.id)) return;
  savingIds.value = toggled(savingIds.value, item.id, true);
  errorKey.value = null;
  try {
    await action();
  } finally {
    savingIds.value = toggled(savingIds.value, item.id, false);
  }
}

function save(item: PickItem): Promise<void> {
  return withPending(item, async () => {
    try {
      item.entryId = (await learnApi.pickSave(item.id)).entryId;
      item.saved = true;
      practiceStep("pick", "saved");
      toast(t("web.translate.savedToDictionary"));
    } catch {
      errorKey.value = "web.learn.pick.stale";
    }
  });
}

function setSaved(item: PickItem, saved: boolean): Promise<void> {
  const entryId = item.entryId;
  if (entryId === null) return Promise.resolve();
  return withPending(item, async () => {
    try {
      await (saved ? api.restoreEntry(entryId) : api.removeEntry(entryId));
      removedIds.value = toggled(removedIds.value, item.id, !saved);
      toast(t(saved ? "web.translate.savedToDictionary" : "web.translate.removed"));
    } catch {
      errorKey.value = "web.common.error";
    }
  });
}

async function saveAll(): Promise<void> {
  const current = set.value;
  if (!current) return;
  try {
    const removed = current.items.filter((item) => removedIds.value.has(item.id));
    const { entries } = await learnApi.pickSaveAll(current.run.id);
    await Promise.all(removed.flatMap((item) => (item.entryId === null ? [] : [api.restoreEntry(item.entryId)])));
    for (const item of current.items) {
      item.saved = true;
      item.entryId = entries.find((entry) => entry.itemId === item.id)?.entryId ?? item.entryId;
    }
    removedIds.value = new Set();
    practiceStep("pick", "saved");
    toast(t("web.translate.savedToDictionary"));
  } catch {
    errorKey.value = "web.learn.pick.stale";
  }
}

onMounted(async () => {
  try {
    const listing = await learnApi.pickPresets();
    presets.value = listing.presets;
    noLanguage.value = listing.noLanguage;
    keepLangValid();
  } catch {
    errorKey.value = "web.common.error";
  } finally {
    loading.value = false;
  }
});
</script>
