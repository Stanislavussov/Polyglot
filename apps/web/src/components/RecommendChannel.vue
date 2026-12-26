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
import { computed, watch } from "vue";
import { createChannelTip } from "../client/channel-tip";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";

const props = defineProps<{ lang: string }>();
const emit = defineEmits<{ recommended: [] }>();

const tip = useScreen(createChannelTip);
const { busy, done, errorKey } = fieldsOf(tip);
const link = computed({ get: () => tip.get().link, set: tip.write });
watch(() => props.lang, tip.clear);

async function send(): Promise<void> {
  if (await tip.send(props.lang)) emit("recommended");
}
</script>
