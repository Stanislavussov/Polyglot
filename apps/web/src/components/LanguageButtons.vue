<template>
  <div v-if="codes.length > 0" class="flex flex-wrap gap-2">
    <button v-for="code in codes" :key="code" type="button" class="btn-secondary" @click="emit('pick', code)">
      <LangFlag :code="code" />{{ languageName(code) }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { languageName } from "../vue/settings";
import LangFlag from "./LangFlag.vue";

defineProps<{ codes: string[] }>();
const emit = defineEmits<{ pick: [code: string] }>();
</script>
