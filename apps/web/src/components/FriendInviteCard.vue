<template>
  <!-- What a friend's link opens: who invites, the word it brings, and one button. A tap, not the visit itself, makes them friends.
       The height is held while the answer is on its way, so the page below does not jump. -->
  <div :class="['card mt-6 flex flex-col items-center text-center', isWordToken(token) ? 'min-h-[30rem]' : isClimbToken(token) ? 'min-h-96' : 'min-h-72']" aria-live="polite">
    <MonsterLoader v-if="busy && !answer" compact :label="t('web.common.loading')" />
    <template v-else-if="answer && answer.status !== 'expired'">
      <MonsterFigure :monster="answer.inviter.monster" :face="answer.status === 'friends' && !offered ? 'happy' : 'smile'" class="size-32" />
      <p ref="result" tabindex="-1" class="mt-4 max-w-full break-words text-xl font-semibold outline-none">{{ screen.title() }}</p>
      <div v-if="answer.word" class="mt-4 w-full max-w-md rounded-2xl bg-surface-muted p-4 text-left">
        <WordHeadline :size="headlineSizeFor(answer.word.original)" :text="answer.word.original" :emoji="answer.word.emoji" :lang="answer.word.sourceLang" />
        <TranslationLines v-if="answer.word.meanings.length" class="mt-3" :lines="answer.word.meanings" />
      </div>
      <template v-if="offered">
        <p v-if="answer.climb" class="mt-4 max-w-md text-base text-ink-muted">{{ t("web.climb.sees") }}</p>
        <p v-else-if="answer.word && answer.status === 'open'" class="mt-4 max-w-full break-words text-base text-ink-muted">
          {{ t("web.friends.takeWordHint", { name: answer.inviter.nickname }) }}
        </p>
        <button type="button" class="btn-primary mt-4" :disabled="busy" @click="accept">
          {{ t(answer.climb ? "web.climb.join" : answer.word ? "web.friends.takeWord" : "web.friends.join") }}
        </button>
      </template>
    </template>
    <p v-else-if="answer" class="text-base">{{ t("web.friends.expired") }}</p>
    <p v-if="failed" role="alert" class="mt-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <button v-if="failed && !answer" type="button" class="btn-secondary mt-3" @click="screen.open">{{ t("web.common.retry") }}</button>
  </div>
</template>

<script setup lang="ts">
import { isClimbToken, isWordToken } from "@polyglot/core/word-link";
import { computed, nextTick, onMounted, ref } from "vue";
import { createFriendInvite, isOffered } from "../client/friends";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { headlineSizeFor } from "../vue/word-card";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

const props = defineProps<{ token: string }>();
const emit = defineEmits<{ joined: [] }>();

const screen = useScreen(createFriendInvite, props.token);
const { answer, busy, failed } = fieldsOf(screen);
const offered = computed(() => isOffered(screen.get()));
const result = ref<HTMLElement | null>(null);

async function accept(): Promise<void> {
  if (!(await screen.accept())) return;
  emit("joined");
  // The pressed button is gone: focus goes to what replaced it.
  await nextTick();
  result.value?.focus();
}

onMounted(screen.open);
</script>
