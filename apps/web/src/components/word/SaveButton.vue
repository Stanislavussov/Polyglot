<template>
  <!-- The name shows on every width: on phones the icon goes and the word stays. -->
  <button type="button" class="btn-card shrink-0 !bg-primary !text-primary-fg">
    <BookmarkPlus class="size-4 shrink-0 max-[429px]:hidden" stroke-width="2.5" aria-hidden="true" />
    {{ t("web.translate.save") }}
  </button>
</template>

<script setup lang="ts">
import { BookmarkPlus } from "lucide-vue-next";
import { t } from "../../lib/i18n";
</script>
