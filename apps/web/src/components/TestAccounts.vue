<template>
  <SettingsRow v-if="me?.features.testAccounts" v-model:open="open" :icon="FlaskConical" :title="t('web.testAccounts.title')">
    <div class="space-y-4">
      <p class="text-sm text-ink-muted">{{ t("web.testAccounts.hint") }}</p>
      <button type="button" class="btn-primary" :disabled="busy" @click="accounts.open()">
        {{ t("web.testAccounts.create") }}
      </button>
      <p v-if="problem" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(problem) }}</p>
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
            @click="accounts.open(item.id)"
          >
            {{ t("web.testAccounts.open") }}
          </button>
          <button
            type="button"
            class="state-layer min-h-11 rounded-full px-3 text-sm font-semibold text-danger disabled:opacity-60"
            :disabled="busy"
            :aria-label="`${t('web.testAccounts.delete')}: ${t('web.testAccounts.name', { id: item.id })}`"
            @click="accounts.remove(item.id)"
          >
            {{ t("web.testAccounts.delete") }}
          </button>
        </li>
      </ul>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { FlaskConical } from "lucide-vue-next";
import { onMounted, ref, watch } from "vue";
import { createTestAccounts } from "../client/test-accounts";
import { lang, t } from "../vue/i18n";
import { loadMe, me } from "../vue/me";
import { fieldsOf, useScreen } from "../vue/use-screen";
import SettingsRow from "./SettingsRow.vue";

const open = ref(false);
const accounts = useScreen(createTestAccounts);
const { items, busy, problem } = fieldsOf(accounts);

const created = (date: string) =>
  new Date(date).toLocaleString(lang.value, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

watch(open, (isOpen) => {
  if (isOpen) void accounts.load();
});
onMounted(() => void loadMe());
</script>
