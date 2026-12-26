<template>
  <div class="space-y-4">
    <div class="card">
      <div class="flex items-center gap-4">
        <div class="h-20 shrink-0"><FeedMonster mood="smile" /></div>
        <div class="min-w-0">
          <h2 data-heading tabindex="-1" class="text-xl font-bold outline-none">{{ t(met.length > 0 ? "web.welcome.yours" : "web.welcome.ready") }}</h2>
          <p v-if="met.length > 0" class="mt-1 text-sm text-ink-muted">{{ t("web.welcome.yoursHint") }}</p>
        </div>
      </div>
      <FeedWordList v-if="met.length > 0" class="mt-2" :words="met.map((item) => ({ item }))" :audio="words.audio.value" :state-of="words.stateOf" :pending="words.pending.value" :failed="words.failed.value" @change="words.changeWord" />
      <div v-if="phrases.missed.length + phrases.right.length > 0" class="mt-4 space-y-4">
        <GamePhrases game="run" :missed="phrases.missed" :right="phrases.right" @listen="emit('listen', $event)" />
      </div>
      <p v-if="ending.trial" class="mt-4 flex items-start gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
        <Gift class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>{{ t("web.welcome.trial", ending.trial) }}</span>
      </p>
    </div>

    <section v-if="ending.offer" class="card" aria-labelledby="welcome-offer">
      <h2 id="welcome-offer" class="text-xl font-bold">{{ t("web.offer.title", { plan: ending.offer.label }) }}</h2>
      <p class="mt-1 text-sm font-semibold text-primary">{{ offerDeadline(ending.offer.endsAt) }}</p>
      <OfferPrice class="mt-4" :offer="ending.offer" :trial="ending.trial !== null" />
      <ul class="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <li v-for="id in ending.offer.features" :key="id" class="flex items-start gap-3 text-sm">
          <component :is="PAID_FEATURES[id].icon" class="size-5 shrink-0 text-primary" aria-hidden="true" />{{ t(PAID_FEATURES[id].label) }}
        </li>
      </ul>
    </section>
    <p v-if="offerEnded" role="alert" class="rounded-2xl bg-surface px-4 py-3 text-base">{{ t("web.offer.ended") }}</p>
    <p v-if="buyFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-base text-danger">{{ t("web.plan.checkoutFailed") }}</p>

    <!-- Both ways on are buttons side by side: going on without paying is never harder to find. -->
    <div class="page-action flex flex-wrap justify-end gap-3">
      <button v-if="inSheet" type="button" :class="goOnClass" @click="emit('done')">{{ goOnLabel }}</button>
      <a v-else :href="next" :class="goOnClass">{{ goOnLabel }}</a>
      <button v-if="ending.offer" type="button" class="btn-primary" :disabled="busy" @click="emit('buy')">{{ offerButton(ending.offer) }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Gift } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { PAID_FEATURES } from "../lib/paid-features";
import type { WelcomeEnding } from "../lib/types";
import type { useFirstWords } from "../lib/use-first-words";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import { offerButton, offerDeadline } from "../lib/welcome-offer";
import FeedMonster from "./FeedMonster.vue";
import FeedWordList from "./FeedWordList.vue";
import GamePhrases from "./GamePhrases.vue";
import OfferPrice from "./OfferPrice.vue";

const props = defineProps<{
  ending: WelcomeEnding;
  words: ReturnType<typeof useFirstWords>;
  /** Met in the short run: unlike the words they are not kept by themselves. */
  phrases: { missed: readonly PlayedPhrase[]; right: readonly PlayedPhrase[] };
  next: string;
  inSheet?: boolean;
  busy: boolean;
  offerEnded: boolean;
  buyFailed: boolean;
}>();
const emit = defineEmits<{ buy: []; done: []; listen: [phraseId: string] }>();

const met = computed(() => props.words.met.value);
const goOnClass = computed(() => (props.ending.offer ? "btn-secondary" : "btn-primary"));
const goOnLabel = computed(() => {
  if (props.ending.offer) return t("web.welcome.later");
  if (props.inSheet) return t("web.common.done");
  return t(props.next === "/learn/games/" ? "web.welcome.play" : "web.welcome.next");
});
</script>
