<template>
  <div>
    <h2 ref="title" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.login.confirmTitle") }}</h2>
    <p class="mt-3 text-3xl font-extrabold tabular-nums tracking-widest">{{ code }}</p>
    <p class="mt-3 text-base">{{ t("web.login.confirmHint") }}</p>
    <p class="mt-4 flex items-center justify-center gap-2 text-sm text-ink-muted">
      <LoaderCircle class="size-4 shrink-0 animate-spin" aria-hidden="true" />
      {{ t("web.login.waiting") }}
    </p>
    <a :href="href" target="_blank" rel="noopener" class="provider-btn mt-6">
      <TelegramLogo class="absolute left-4 size-5" />
      {{ t("web.login.openTelegram") }}
    </a>
    <button type="button" class="filter-reset mt-2" @click="emit('cancel')">{{ t("web.login.cancel") }}</button>
  </div>
</template>

<script setup lang="ts">
import { LoaderCircle } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { t } from "../vue/i18n";
import TelegramLogo from "./TelegramLogo.vue";

defineProps<{ href: string; code: string }>();
const emit = defineEmits<{ cancel: [] }>();

// The panel takes the place of the button that was pressed, so focus moves to it.
const title = ref<HTMLElement | null>(null);
onMounted(() => title.value?.focus());
</script>
