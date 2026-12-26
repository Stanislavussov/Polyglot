<template>
  <nav aria-label="Panel">
    <PanelMenuLink :page="OVERVIEW" :current="current" />
    <section v-for="section in SECTIONS" :key="section.name" class="mt-2 grid grid-cols-2 lg:mt-3 lg:block">
      <h2 class="col-span-2 px-3 pb-1 text-xs font-medium text-gray-500">{{ section.name }}</h2>
      <PanelMenuLink v-for="page in section.pages" :key="page.href" :page="page" :current="current" />
    </section>
  </nav>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { OVERVIEW, placeOf, SECTIONS } from "../lib/navigation";
import PanelMenuLink from "./PanelMenuLink.vue";

const props = defineProps<{ path: string }>();
const current = computed(() => placeOf(props.path)?.page.href ?? null);
</script>
