<template>
  <!-- One grammar check for its Learn page and the translate box's check mode: same box, same result card. -->
  <div class="space-y-4">
    <ComposerCard
      :id="id"
      ref="composer"
      v-model="text"
      :placeholder="t('web.learn.grammar.placeholder')"
      :submit-label="t('web.learn.grammar')"
      :max-length="MAX_TEXT"
      :busy="busy"
      @submit="check"
    >
      <template #tools="{ voiceBusy }"><slot name="tools" :busy="busy || voiceBusy" /></template>
      <template #notice>
        <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
        <p v-else-if="errorText" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ errorText }}</p>
      </template>
    </ComposerCard>

    <article v-if="result" class="card space-y-4" aria-live="polite">
      <template v-if="result.status === 'unsupported_language'">
        <p>{{ t("web.learn.grammar.unsupported", { languages: result.languages.join(", ") }) }}</p>
      </template>
      <template v-else-if="result.errors.length === 0">
        <p class="font-semibold">{{ t("web.learn.grammar.correct") }}</p>
        <template v-if="result.naturalAlternative">
          <p class="text-sm">{{ t("web.learn.grammar.natural") }}</p>
          <p class="italic">{{ result.naturalAlternative }}</p>
        </template>
      </template>
      <template v-else>
        <h2 class="font-semibold">{{ t("web.learn.grammar.issues") }}</h2>
        <ol class="space-y-3">
          <li v-for="(issue, index) in result.errors" :key="index" class="space-y-1 rounded-2xl bg-surface-muted px-4 py-3 text-sm">
            <p>
              {{ index + 1 }}. <s>{{ issue.fragment }}</s> → <b>{{ issue.correction }}</b>
            </p>
            <p><span class="inline-block rounded-full bg-primary-soft px-2 py-0.5 font-medium text-primary-soft-fg">{{ issue.categoryLabel }}</span></p>
            <p>{{ t("web.learn.grammar.why") }} {{ issue.explanation }}</p>
            <p>{{ t("web.learn.grammar.example") }} <i>{{ issue.example }}</i></p>
          </li>
        </ol>
        <p class="border-t border-line pt-3 text-sm">
          <span class="font-semibold">{{ t("web.learn.grammar.corrected") }}</span> {{ result.correctedText }}
        </p>
      </template>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ApiError } from "../lib/api-error";
import { t } from "../vue/i18n";
import { practiceStep } from "../vue/practice-log";
import type { GrammarResult } from "../lib/learn-types";
import { learnApi } from "../platform/learn-api";
import ComposerCard from "./ComposerCard.vue";
import LimitNotice from "./LimitNotice.vue";

const MAX_TEXT = 1000;

defineProps<{ id: string }>();
const text = defineModel<string>("text", { default: "" });
const composer = ref<InstanceType<typeof ComposerCard> | null>(null);
const el = computed(() => composer.value?.el ?? null);
const busy = ref(false);
const result = ref<GrammarResult | null>(null);
const empty = computed(() => !busy.value && result.value === null);
defineExpose({ el, empty });
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const errorText = ref<string | null>(null);

async function check(): Promise<void> {
  if (busy.value || text.value.trim() === "") return;
  busy.value = true;
  limit.value = null;
  errorText.value = null;
  practiceStep("grammar", "started");
  try {
    result.value = await learnApi.grammarCheck(text.value.trim());
    if (result.value.status === "checked") practiceStep("grammar", "finished");
  } catch (err) {
    result.value = null;
    if (err instanceof ApiError && err.code === "grammar_limit") {
      const max = err.body.limit ?? 0;
      errorText.value = max > 0 ? t("web.learn.grammar.limit", { limit: max }) : t("web.learn.grammar.notInPlan");
    } else if (err instanceof ApiError && err.code === "limit") {
      limit.value = { reason: err.body.reason as "plan" | "daily_ceiling", resetAt: err.body.resetAt };
    } else if (err instanceof ApiError && err.code === "too_long") {
      errorText.value = t("web.learn.grammar.tooLong", { max: MAX_TEXT });
    } else {
      errorText.value = t("web.learn.grammar.error");
    }
  } finally {
    busy.value = false;
  }
}
</script>
