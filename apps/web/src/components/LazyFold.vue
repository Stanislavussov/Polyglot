<template>
  <!-- A card's row whose text may not be here yet: opened, it asks for it once and shows the wait where the text lands.
       Closing and opening it again after a failure asks again. -->
  <CardFold v-model:open="open" :label="label" :icon="icon" :plain="plain" :disabled="pending ? !filled || !!lazy : !filled && !lazy">
    <slot />
    <template v-if="lazy">
      <ExploreNotice v-if="lazy.notice" :notice="lazy.notice" />
      <MonsterLoader v-else inline on-muted :label="t('web.common.loading')" />
    </template>
  </CardFold>
</template>

<script setup lang="ts">
import { type Component, ref, watch } from "vue";
import { t } from "../vue/i18n";
import type { FoldState } from "../lib/use-card-details";
import CardFold from "./CardFold.vue";
import ExploreNotice from "./ExploreNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";

/** `filled`: there is text to show already; `lazy`: there is more to fetch; `pending`: the card still streams in. */
const props = defineProps<{ label: string; icon?: Component; plain?: boolean; filled: boolean; lazy?: FoldState; pending?: boolean; expanded?: boolean }>();
const emit = defineEmits<{ load: [] }>();

const open = ref(props.expanded);
watch(open, (now) => {
  if (now && props.lazy) emit("load");
});
</script>
