<template>
  <!-- The Mentor page's chat: the conversation, then the box under it, then earlier topics. -->
  <section class="space-y-4">
    <div class="flex min-h-11 items-center justify-between gap-3">
      <slot name="title" />
      <button type="button" class="btn-secondary ml-auto" :disabled="chat.busy.value || chat.current.value.turns.length === 0" @click="chat.startNew()">
        {{ t("web.learn.mentor.newTopic") }}
      </button>
    </div>

    <p v-if="chat.current.value.turns.length === 0" class="card text-base">{{ t("web.learn.mentor.intro") }}</p>
    <MentorTurns :turns="chat.current.value.turns" :busy="chat.busy.value" />

    <!-- A chat reads top to bottom, so the question box follows the conversation instead of the page top. -->
    <div ref="box">
      <ComposerCard
        :id="id"
        ref="composer"
        v-model="question"
        :placeholder="t('web.explore.questionPlaceholder')"
        :submit-label="t('web.explore.send')"
        :max-length="MAX_MENTOR_QUESTION"
        :busy="chat.busy.value"
        @submit="ask"
      >
        <template #tools><slot name="tools" :busy="chat.busy.value" /></template>
        <template #notice>
          <MentorNotice :locked-hint="chat.lockedHint.value" :limit="chat.limit.value" :error-text="chat.errorText.value" />
        </template>
      </ComposerCard>
    </div>

    <MentorTopics v-if="chat.earlier.value.length > 0" class="border-t border-line pt-4" :threads="chat.earlier.value" @open="chat.resume" @forget="chat.forget" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { t } from "../lib/i18n";
import { MAX_MENTOR_QUESTION, useMentorChat } from "../lib/use-mentor-chat";
import ComposerCard from "./ComposerCard.vue";
import MentorNotice from "./MentorNotice.vue";
import MentorTopics from "./MentorTopics.vue";
import MentorTurns from "./MentorTurns.vue";

defineProps<{ id: string }>();
const question = defineModel<string>("question", { default: "" });

const chat = useMentorChat();
const box = ref<HTMLElement | null>(null);
const composer = ref<InstanceType<typeof ComposerCard> | null>(null);
const el = computed(() => composer.value?.el ?? null);
defineExpose({ el });

async function ask(): Promise<void> {
  if (!(await chat.ask(question.value))) return;
  question.value = "";
  await nextTick();
  box.value?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
</script>
