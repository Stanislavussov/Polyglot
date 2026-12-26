<template>
  <main class="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
    <!-- Shown once its language is known, so the text does not change under the reader's eyes. -->
    <section v-if="ready" class="card w-full max-w-sm px-6 py-8 text-center sm:px-8 sm:py-10" aria-labelledby="test-link-title">
      <MonsterMark class="mx-auto size-14" />
      <h1 id="test-link-title" class="mt-6 text-balance text-2xl font-bold tracking-tight">{{ t("web.testLink.title") }}</h1>
      <p v-if="state === 'gone'" ref="gone" role="alert" tabindex="-1" class="mt-3 text-base outline-none">
        {{ t("web.testLink.gone") }}
      </p>
      <template v-else>
        <p class="mt-3 text-base">{{ t("web.testLink.text") }}</p>
        <!-- A press, not the visit itself, uses the link up: messengers open links to draw a preview. -->
        <button type="button" class="btn-primary mt-8 w-full" :disabled="state === 'busy'" @click="enter">
          {{ t("web.testLink.enter") }}
        </button>
        <p v-if="state === 'failed'" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {{ t("web.common.error") }}
        </p>
      </template>
    </section>
  </main>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from "vue";
import { createTestLink } from "../client/test-accounts";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import MonsterMark from "./MonsterMark.vue";

const link = useScreen(createTestLink, window.location.hash.slice(1));
const { ready, state } = fieldsOf(link);
const gone = ref<HTMLElement | null>(null);

async function enter(): Promise<void> {
  await link.enter();
  if (state.value !== "gone") return;
  await nextTick();
  gone.value?.focus();
}

onMounted(link.open);
</script>
