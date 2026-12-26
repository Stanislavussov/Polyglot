<template>
  <div
    v-if="me?.testAccount"
    role="region"
    :aria-label="t('web.testAccounts.title')"
    class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-secondary px-4 py-1 text-sm text-secondary-fg"
  >
    <FlaskConical class="size-4 shrink-0" aria-hidden="true" />
    <span class="font-semibold">{{ t("web.testAccounts.name", { id: me.id }) }}</span>
    <button
      type="button"
      class="min-h-11 px-2 font-semibold underline underline-offset-4 disabled:opacity-60"
      :disabled="leaving"
      @click="exit.leave"
    >
      {{ t("web.testAccounts.leave") }}
    </button>
    <span v-if="failed" role="alert">{{ t("web.common.error") }}</span>
  </div>
</template>

<script setup lang="ts">
import { FlaskConical } from "lucide-vue-next";
import { onMounted } from "vue";
import { createTestAccountExit } from "../client/test-accounts";
import { t } from "../vue/i18n";
import { loadMe, me } from "../vue/me";
import { fieldsOf, useScreen } from "../vue/use-screen";

const exit = useScreen(createTestAccountExit);
const { leaving, failed } = fieldsOf(exit);

onMounted(() => void loadMe());
</script>
