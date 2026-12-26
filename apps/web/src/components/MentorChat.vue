<template>
  <!-- One mentor chat for the Mentor page and the translate box's mentor mode. On its own page it reads like a chat app,
       the box last at the foot of the screen; in the translate box the box keeps the translate box's place, so a mode
       switch never moves it. -->
  <section class="flex flex-col gap-4">
    <!-- The translate box draws this row itself, the same row in every mode, so the box never moves when the mode changes. -->
    <div v-if="toolbar" class="flex min-h-11 items-center justify-between gap-3">
      <slot name="title" />
      <MentorNewTopic class="ml-auto" :chat="chat" />
    </div>

    <template v-if="boxLast">
      <MentorTopics v-if="earlier.length > 0" class="border-b border-line pb-4" :threads="earlier" @open="chat.resume" />
      <p v-if="turns.length === 0" class="card text-base">{{ t("web.learn.mentor.intro") }}</p>
    </template>

    <MentorTurns v-if="turns.length > 0 || busy" :turns="turns" :busy="busy" />

    <!-- A chat reads top to bottom, so the question box follows the conversation instead of the page top. -->
    <div ref="box" :class="{ 'mt-auto': boxLast }">
      <ComposerCard
        :id="id"
        ref="composer"
        v-model="question"
        :placeholder="t('web.explore.questionPlaceholder')"
        :submit-label="t('web.explore.send')"
        :max-length="MAX_MENTOR_QUESTION"
        :busy="busy"
        @submit="press(ask)"
      >
        <template #tools="{ voiceBusy }"><slot name="tools" :busy="busy || voiceBusy" /></template>
        <template #notice>
          <MentorNotice :limit="limit" :error-text="errorText" />
        </template>
      </ComposerCard>
    </div>

    <!-- Under the box, not above it: an empty chat starts where every other translate-box mode starts. -->
    <template v-if="!boxLast">
      <p v-if="turns.length === 0" class="card text-base">{{ t("web.learn.mentor.intro") }}</p>
      <MentorTopics v-if="earlier.length > 0" class="border-t border-line pt-4" :threads="earlier" @open="chat.resume" @forget="chat.forget" />
    </template>
  </section>
</template>

<script setup lang="ts">
import type { PaidFeatureId } from "@polyglot/core/paid-features";
import { computed, nextTick, ref } from "vue";
import { createMentorChat, earlierThreads, isUntouched } from "../client/mentor-chat";
import { MAX_MENTOR_QUESTION } from "../client/mentor-refusal";
import { t } from "../vue/i18n";
import { type PaidFeatureEmits, type PaidFeatureProps, usePaidFeature } from "../vue/paid-features";
import { fieldsOf, useScreen } from "../vue/use-screen";
import ComposerCard from "./ComposerCard.vue";
import MentorNewTopic from "./MentorNewTopic.vue";
import MentorNotice from "./MentorNotice.vue";
import MentorTopics from "./MentorTopics.vue";
import MentorTurns from "./MentorTurns.vue";

const props = withDefaults(defineProps<PaidFeatureProps & { id: string; toolbar?: boolean; boxLast?: boolean }>(), { toolbar: true, boxLast: false });
const question = defineModel<string>("question", { default: "" });

const emit = defineEmits<PaidFeatureEmits>();

const onLocked = (id: PaidFeatureId) => emit("locked", id);
const { press } = usePaidFeature("mentor", () => props.access, onLocked);
const chat = useScreen(createMentorChat, onLocked);
const { busy, limit, errorText } = fieldsOf(chat);
const turns = computed(() => chat.get().current.turns);
const earlier = computed(() => earlierThreads(chat.get()));
const box = ref<HTMLElement | null>(null);
const composer = ref<InstanceType<typeof ComposerCard> | null>(null);
const el = computed(() => composer.value?.el ?? null);
const empty = computed(() => isUntouched(chat.get()));
defineExpose({ el, empty, chat });

async function ask(): Promise<void> {
  if (!(await chat.ask(question.value))) return;
  question.value = "";
  await nextTick();
  box.value?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
</script>
