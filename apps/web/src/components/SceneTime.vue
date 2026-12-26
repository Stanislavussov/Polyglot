<template>
  <div role="group" :aria-label="t('web.scene.label')" class="flex flex-wrap gap-2">
    <ToggleChip v-for="{ time, icon, label } in TIMES" :key="time" :pressed="appearance.get().scene === time" @click="appearance.pickScene(time)">
      <component :is="icon" class="size-5" aria-hidden="true" />{{ t(label) }}
    </ToggleChip>
  </div>
</template>

<script setup lang="ts">
import { Moon, Sun } from "lucide-vue-next";
import { onMounted } from "vue";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import ToggleChip from "./ToggleChip.vue";

const { appearance } = client;
const TIMES = [
  { time: "light", icon: Sun, label: "web.scene.day" },
  { time: "dark", icon: Moon, label: "web.scene.night" },
] as const;

onMounted(appearance.refreshScene);
</script>
