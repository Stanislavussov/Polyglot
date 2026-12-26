<template>
  <section>
    <h1 class="page-title">{{ t("web.monster.title") }}</h1>
    <MonsterEditor class="mt-2" />
  </section>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import MonsterEditor from "./MonsterEditor.vue";
</script>
