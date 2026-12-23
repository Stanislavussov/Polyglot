<template>
  <!-- `literal` is every ordinary translation, so it says nothing; only an idiom matched by meaning gets a name. It heads
       its note instead of sitting beside the language, where a phone had no room for it. -->
  <div v-if="matched || note">
    <h3 v-if="matched" class="word-label">{{ t("web.translate.similarExpression") }}</h3>
    <p v-if="note" class="text-base text-ink-muted"><StreamText v-if="stream" :text="note" /><template v-else>{{ note }}</template></p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { t } from "../../lib/i18n";
import StreamText from "../StreamText.vue";

const props = defineProps<{ type: string | null; note: string | null; stream?: boolean }>();
const matched = computed(() => props.type === "idiomatic_equivalent");
</script>
