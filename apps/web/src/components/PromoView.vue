<template>
  <section>
    <BackLink href="/plan/" :label="t('web.plan.title')" />
    <h1 class="page-title">{{ t("web.promo.title") }}</h1>

    <div class="card mt-6" aria-live="polite">
      <MonsterLoader v-if="checking" compact :label="t('web.common.loading')" />

      <template v-else-if="answer?.status === 'open'">
        <p class="text-base">
          {{ screen.offer() }}
        </p>
        <h2 v-if="answer.plan" class="mt-3 text-xl font-semibold">{{ answer.plan }}</h2>
        <ul class="mt-3 space-y-3">
          <li v-for="feature in answer.features" :key="feature" :class="['flex items-start gap-3', answer.plan ? 'text-base' : 'text-xl font-semibold']">
            <Check class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
            <span class="min-w-0">{{ t(`web.plan.feature.${feature}`) }}</span>
          </li>
        </ul>
        <button type="button" class="btn-primary mt-6" :disabled="busy" @click="activate">{{ t("web.promo.activate") }}</button>
      </template>

      <template v-else-if="success">
        <p ref="result" tabindex="-1" class="flex items-start gap-3 text-base outline-none">
          <Gift class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
          <span class="min-w-0">{{ success }}</span>
        </p>
        <a href="/translate/" class="btn-primary mt-6">{{ t("web.welcome.start") }}</a>
      </template>

      <form v-else @submit.prevent="screen.check">
        <label for="promo-code" class="text-base font-medium">{{ t("web.promo.field") }}</label>
        <input
          id="promo-code"
          v-model="typed"
          class="field mt-2 uppercase"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="100"
          :aria-invalid="refusal !== null"
          :aria-describedby="refusal ? 'promo-refusal' : undefined"
        />
        <p v-if="refusal" id="promo-refusal" role="alert" class="mt-3 text-sm text-danger">{{ refusal }}</p>
        <button type="submit" class="btn-primary mt-4" :disabled="!typed.trim()">{{ t("web.welcome.next") }}</button>
      </form>

      <p v-if="failed" role="alert" class="mt-4 text-sm text-danger">{{ t("web.common.error") }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Check, Gift } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { createPromo } from "../client/promo";
import { promoCodeIn } from "../lib/promo";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import MonsterLoader from "./MonsterLoader.vue";

const screen = useScreen(createPromo, promoCodeIn(window.location.pathname + window.location.search) ?? "");
const { answer, checking, busy, failed } = fieldsOf(screen);
const typed = computed({ get: () => screen.get().code, set: screen.write });
const refusal = computed(screen.refusal);
const success = computed(screen.success);
const result = ref<HTMLElement | null>(null);

async function activate(): Promise<void> {
  await screen.activate();
  await nextTick();
  result.value?.focus();
}

onMounted(() => {
  if (typed.value) void screen.check();
});
</script>
