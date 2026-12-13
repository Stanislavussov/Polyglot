<template>
  <button
    type="button"
    class="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
    :aria-expanded="expanded"
    :aria-controls="controls"
    @click="expanded = !expanded"
  >
    <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
    {{ expanded ? t("web.translate.showLess") : t("web.translate.showMore") }}
  </button>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import { t } from "../lib/i18n";

defineProps<{ controls: string }>();
const expanded = defineModel<boolean>({ required: true });
</script>
