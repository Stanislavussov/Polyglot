<template>
  <article class="space-y-6">
    <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.talk.review.title") }}</h2>

    <p v-if="!detail.review" class="card text-ink-muted">{{ t(lesson ? "web.lesson.review.none" : "web.talk.review.none") }}</p>
    <p v-else class="card text-xl">{{ detail.review.summary }}</p>

    <section class="space-y-3">
      <h3 class="text-xl font-semibold">{{ t("web.talk.review.mistakes") }}</h3>
      <p v-if="detail.mistakes.length === 0" class="text-ink-muted">{{ t("web.talk.review.noMistakes") }}</p>
      <ol v-else class="space-y-3">
        <li v-for="mistake in detail.mistakes" :key="mistake.id" class="space-y-1 rounded-2xl bg-surface-muted px-4 py-3 text-base [overflow-wrap:anywhere]">
          <p><s>{{ mistake.fragment }}</s> → <b>{{ mistake.correction }}</b></p>
          <p class="text-sm">{{ mistake.explanation }}</p>
          <p v-if="mistake.example" class="text-sm text-ink-muted">{{ t("web.learn.grammar.example") }} <i>{{ mistake.example }}</i></p>
        </li>
      </ol>
    </section>

    <section v-if="detail.review?.naturalPhrases.length" class="space-y-3">
      <h3 class="text-xl font-semibold">{{ t("web.talk.review.phrases") }}</h3>
      <ul class="space-y-3">
        <li v-for="item in detail.review.naturalPhrases" :key="item.phrase" class="card !p-4 [overflow-wrap:anywhere]">
          <p class="text-xl">{{ item.phrase }}</p>
          <p class="text-sm text-ink-muted">{{ item.meaning }}</p>
        </li>
      </ul>
    </section>

    <section v-if="detail.review?.newWords.length" class="space-y-3">
      <h3 class="text-xl font-semibold">{{ t("web.talk.review.words") }}</h3>
      <ul class="space-y-3">
        <li v-for="item in detail.review.newWords" :key="item.phrase" class="card flex flex-wrap items-center gap-3 !p-4">
          <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span class="block text-xl">{{ item.phrase }}</span>
            <span class="block text-sm text-ink-muted">{{ item.meaning }}</span>
          </span>
          <!-- The translate page saves it, with the card the learner would get for any other word. -->
          <a class="btn-secondary shrink-0" :href="`/translate/?q=${encodeURIComponent(item.phrase)}`">
            <BookPlus class="size-4" aria-hidden="true" />{{ t("web.talk.review.save") }}
          </a>
        </li>
      </ul>
    </section>

    <details class="card">
      <summary class="min-h-11 cursor-pointer py-2 text-xl font-semibold">{{ t("web.talk.review.transcript") }}</summary>
      <TalkTranscript class="mt-4" :lines="lines" show-mistakes :kind="kind" />
    </details>

    <div class="flex flex-wrap gap-3">
      <button type="button" class="btn-primary" @click="emit('again')">
        <Mic class="size-4" aria-hidden="true" />{{ t(lesson ? "web.lesson.review.again" : "web.talk.review.again") }}
      </button>
      <a v-if="detail.mistakes.length > 0" class="btn-secondary" href="/learn/mistakes/">{{ t("web.talk.review.practice") }}</a>
    </div>
  </article>
</template>

<script setup lang="ts">
import { BookPlus, Mic } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { t } from "../vue/i18n";
import type { TalkDetail } from "../lib/talk-types";
import type { TalkLine } from "../lib/talk-transcript";
import TalkTranscript from "./TalkTranscript.vue";

const props = defineProps<{ detail: TalkDetail; kind?: "talk" | "lesson" }>();
const lesson = computed(() => props.kind === "lesson");
const emit = defineEmits<{ again: [] }>();
const heading = ref<HTMLElement | null>(null);

const lines = computed<TalkLine[]>(() =>
  props.detail.turns.map((turn) => ({
    turnId: turn.id,
    role: turn.role,
    text: turn.text,
    mistakes: props.detail.mistakes.filter((mistake) => mistake.turnId === turn.id),
  })),
);

// The review replaces the call: focus follows it, so a screen reader starts reading from its title.
onMounted(() => nextTick(() => heading.value?.focus()));
</script>
