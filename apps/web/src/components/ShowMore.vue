<template>
  <CardFold v-model:open="open" :label="open ? t('web.translate.showLess') : t('web.translate.showMore')" :disabled="disabled"><slot /></CardFold>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { t } from "../lib/i18n";
import CardFold from "./CardFold.vue";

defineProps<{ disabled?: boolean }>();
const open = ref(false);
</script>
