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
import { ApiError } from "../lib/api-error";
import { setLang, t } from "../vue/i18n";
import { enterByTestLink } from "../lib/test-accounts";
import MonsterMark from "./MonsterMark.vue";

const token = window.location.hash.slice(1);
const state = ref<"idle" | "busy" | "failed" | "gone">(token ? "idle" : "gone");
const ready = ref(false);
const gone = ref<HTMLElement | null>(null);

async function enter(): Promise<void> {
  state.value = "busy";
  try {
    await enterByTestLink(token);
  } catch (error) {
    state.value = error instanceof ApiError && error.status === 404 ? "gone" : "failed";
    if (state.value === "gone") {
      await nextTick();
      gone.value?.focus();
    }
  }
}

onMounted(async () => {
  // As on the login page: nobody's settings are known here. English stays if the language does not load.
  await setLang(navigator.language.slice(0, 2)).catch(() => undefined);
  ready.value = true;
});
</script>
