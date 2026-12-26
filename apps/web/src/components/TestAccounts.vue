<template>
  <SettingsRow v-if="me?.features.testAccounts" v-model:open="open" :icon="FlaskConical" :title="t('web.testAccounts.title')">
    <div class="space-y-4">
      <p class="text-sm text-ink-muted">{{ t("web.testAccounts.hint") }}</p>
      <button type="button" class="btn-primary" :disabled="busy" @click="run(() => openTestAccount())">
        {{ t("web.testAccounts.create") }}
      </button>
      <p v-if="error" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</p>
      <ul v-if="items.length > 0" class="divide-y divide-line">
        <li v-for="item in items" :key="item.id" class="flex flex-wrap items-center gap-2 py-3">
          <span class="min-w-32 flex-1">
            <span class="block text-base font-medium">{{ t("web.testAccounts.name", { id: item.id }) }}</span>
            <span class="block text-sm text-ink-muted">{{ created(item.createdAt) }}, {{ item.plan }}</span>
          </span>
          <button
            type="button"
            class="btn-secondary"
            :disabled="busy"
            :aria-label="`${t('web.testAccounts.open')}: ${t('web.testAccounts.name', { id: item.id })}`"
            @click="run(() => openTestAccount(item.id))"
          >
            {{ t("web.testAccounts.open") }}
          </button>
          <button
            type="button"
            class="state-layer min-h-11 rounded-full px-3 text-sm font-semibold text-danger disabled:opacity-60"
            :disabled="busy"
            :aria-label="`${t('web.testAccounts.delete')}: ${t('web.testAccounts.name', { id: item.id })}`"
            @click="run(() => remove(item.id))"
          >
            {{ t("web.testAccounts.delete") }}
          </button>
        </li>
      </ul>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { ApiError } from "../lib/api-error";
import { FlaskConical } from "lucide-vue-next";
import { onMounted, ref, watch } from "vue";
import { api } from "../platform/api";
import { lang, t } from "../vue/i18n";
import { loadMe, me } from "../vue/me";
import { openTestAccount } from "../lib/test-accounts";
import { toast } from "../vue/toast";
import type { TestAccount } from "../lib/types";
import SettingsRow from "./SettingsRow.vue";

const open = ref(false);
const items = ref<TestAccount[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

const created = (date: string) =>
  new Date(date).toLocaleString(lang.value, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = null;
  try {
    await action();
  } catch (failure) {
    const paid = failure instanceof ApiError && failure.status === 409;
    error.value = t(paid ? "web.testAccounts.paid" : "web.common.error");
  } finally {
    busy.value = false;
  }
}

async function load(): Promise<void> {
  items.value = (await api.testAccounts()).items;
}

async function remove(id: number): Promise<void> {
  await api.deleteTestAccount(id);
  items.value = items.value.filter((item) => item.id !== id);
  toast(t("web.testAccounts.deleted"));
}

watch(open, (isOpen) => {
  if (isOpen) void run(load);
});
onMounted(() => void loadMe());
</script>
