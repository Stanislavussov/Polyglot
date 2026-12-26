<template>
  <form class="space-y-2" @submit.prevent="send">
    <div class="flex flex-col gap-2 sm:flex-row">
      <label class="sr-only" for="recommend-channel">{{ t("web.learn.videos.recommend.label") }}</label>
      <input id="recommend-channel" v-model="link" class="field" type="text" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="500" :placeholder="t('web.learn.videos.recommend.label')" />
      <button type="submit" class="btn-secondary shrink-0" :disabled="busy || link.trim() === ''">
        <Loader2 v-if="busy" class="size-4 animate-spin" aria-hidden="true" />{{ t("web.learn.videos.recommend.button") }}
      </button>
    </div>
    <p v-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>
    <p v-else class="text-sm text-ink-muted" role="status">{{ busy ? t("web.learn.videos.recommend.checking") : done }}</p>
  </form>
</template>

<script setup lang="ts">
import { Loader2 } from "lucide-vue-next";
import { ref, watch } from "vue";
import { ApiError } from "../lib/api-error";
import { t } from "../vue/i18n";
import { learnApi } from "../platform/learn-api";

const props = defineProps<{ lang: string }>();
const emit = defineEmits<{ recommended: [] }>();

const ERRORS: Record<string, string> = {
  invalid_link: "web.learn.videos.recommend.invalid",
  not_fit: "web.learn.videos.recommend.notFit",
  daily_limit: "web.learn.videos.recommend.limit",
};

const link = ref("");
const busy = ref(false);
const done = ref("");
const errorKey = ref<string | null>(null);

function clear(): void {
  done.value = "";
  errorKey.value = null;
}
watch(() => props.lang, clear);

/** Waits for the answer: the channel is read and checked before the others see it. */
async function send(): Promise<void> {
  if (busy.value) return;
  clear();
  busy.value = true;
  try {
    const { status, name } = await learnApi.recommendChannel(props.lang, link.value.trim());
    done.value = t(`web.learn.videos.recommend.${status}`, { name });
    link.value = "";
    emit("recommended");
  } catch (err) {
    errorKey.value = (err instanceof ApiError && err.code && ERRORS[err.code]) || "web.learn.videos.recommend.failed";
  } finally {
    busy.value = false;
  }
}
</script>
