<template>
  <section>
    <h1 class="page-title">{{ t("web.monster.title") }}</h1>
    <p class="mt-2 text-base text-ink-muted">{{ t("web.monster.intro") }}</p>

    <MonsterLoader v-if="!loaded" :label="t('web.common.loading')" />

    <!-- On a phone: the monster, its parts, then the name; on a wide screen the parts stand beside both. -->
    <form v-else class="mt-6 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]" @submit.prevent="save">
      <div class="card grid place-items-center">
        <MonsterFigure :monster="draft" :face="face" class="my-2 h-44 w-44 sm:h-60 sm:w-60" />
        <div class="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" class="btn-secondary" @click="change(randomMonster(Math.random))">
            <Dices class="size-5" aria-hidden="true" />{{ t("web.monster.random") }}
          </button>
          <button type="button" class="btn-secondary" :disabled="past.length === 0" @click="undo">
            <Undo2 class="size-5" aria-hidden="true" />{{ t("web.monster.undo") }}
          </button>
        </div>
      </div>

      <div class="card lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div class="flex" role="group" :aria-label="t('web.monster.title')">
          <button
            v-for="(parts, name) in GROUPS"
            :key="name"
            type="button"
            class="group-tab"
            :aria-pressed="parts.includes(part)"
            @click="part = parts[0]!"
          >
            {{ t(`web.monster.group.${name}`) }}
          </button>
        </div>
        <div class="rounded-b-2xl bg-surface-muted px-3 pb-3 sm:px-4 sm:pb-4">
          <div class="flex flex-wrap gap-x-5 border-b border-line" role="group" :aria-label="t(`web.monster.group.${group}`)">
            <button v-for="name in GROUPS[group]" :key="name" type="button" class="part-tab" :aria-pressed="part === name" @click="part = name">
              {{ t(`web.monster.part.${name}`) }}
            </button>
          </div>
          <fieldset class="mt-3">
            <legend class="sr-only">{{ t(`web.monster.part.${part}`) }}</legend>
            <div class="grid grid-cols-3 gap-2 sm:gap-3">
              <label v-for="(option, index) in MONSTER_PARTS[part]" :key="`${part}-${option}`" class="option">
                <input
                  type="radio"
                  class="sr-only"
                  :name="part"
                  :checked="draft[part] === option"
                  :aria-label="t('web.monster.option', { n: index + 1 })"
                  @change="change({ ...draft, [part]: option })"
                />
                <MonsterFigure :monster="{ ...draft, [part]: option }" :close="CLOSE_UP.has(part)" class="h-16 w-full sm:h-20 lg:h-28" />
                <Check v-if="draft[part] === option" class="absolute right-1.5 top-1.5 size-5 rounded-full bg-primary p-0.5 text-primary-fg" aria-hidden="true" />
              </label>
            </div>
          </fieldset>
        </div>
      </div>

      <div class="card self-start">
        <label for="nickname" class="text-base font-medium">{{ t("web.monster.nickname") }}</label>
        <input
          id="nickname"
          ref="field"
          v-model="nickname"
          class="field mt-2"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          maxlength="40"
          :aria-invalid="problem !== null"
          aria-describedby="nickname-hint"
          @input="problem = null"
        />
        <p id="nickname-hint" class="mt-2 text-sm" :class="problem ? 'text-danger' : 'text-ink-muted'" aria-live="polite">
          {{ t(problem ? `web.monster.problem.${problem}` : "web.monster.nicknameHint") }}
        </p>
      </div>

      <div class="card lg:col-span-2">
        <h2 class="text-xl font-bold">{{ t("web.monster.ready") }}</h2>
        <div class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3">
          <button v-for="(monster, index) in ready" :key="index" type="button" class="option" :aria-label="t('web.monster.take', { n: index + 1 })" @click="change(monster)">
            <MonsterFigure :monster="monster" class="h-20 w-full" />
          </button>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="btn-secondary" @click="ready = crowd()">
            <RefreshCw class="size-5" aria-hidden="true" />{{ t("web.monster.more") }}
          </button>
          <button type="button" class="btn-secondary" :disabled="sameMonster(draft, DEFAULT_MONSTER)" @click="change(DEFAULT_MONSTER)">
            {{ t("web.monster.default") }}
          </button>
        </div>
      </div>

      <!-- One Save for the monster and the name together, in reach from any part of the page: inside the name's card it read as saving only the name. -->
      <div class="save-bar lg:col-span-2 lg:w-96 lg:justify-self-center">
        <!-- On a phone the big monster scrolls away: this one shows each change and is glad when it is saved. -->
        <MonsterFigure :monster="draft" :face="face" class="ml-2 size-11 shrink-0 lg:hidden" />
        <button type="submit" class="btn-primary flex-1" :disabled="busy || !unsaved">
          <Check v-if="!unsaved" class="size-5" aria-hidden="true" />{{ t(unsaved ? "web.monster.save" : "web.common.saved") }}
        </button>
        <p v-if="failed" role="alert" class="w-full px-2 text-center text-sm text-danger">{{ t("web.common.error") }}</p>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import {
  checkNickname,
  DEFAULT_MONSTER,
  MONSTER_PARTS,
  type Monster,
  type MonsterPart,
  type NicknameProblem,
  randomMonster,
} from "@polyglot/core/learner-profile";
import { Check, Dices, RefreshCw, Undo2 } from "lucide-vue-next";
import { computed, onMounted, ref, shallowRef } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { loadMe, me } from "../lib/me-store";
import type { MonsterFace } from "../lib/monster-art";
import { sameMonster, setOwnMonster } from "../lib/own-monster";
import { toast } from "../lib/toast";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";

type Group = "shape" | "face" | "hair" | "extras";
const GROUPS: Record<Group, readonly MonsterPart[]> = {
  shape: ["body", "ears", "color"],
  face: ["eyes", "brows", "nose", "mouth", "mark"],
  hair: ["hair", "hairColor"],
  extras: ["glasses", "earrings"],
};
// Too small to tell apart on a whole monster. Earrings are not here: they hang outside the face.
const CLOSE_UP: ReadonlySet<MonsterPart> = new Set(["eyes", "brows", "nose", "mouth", "mark", "glasses"]);
const READY_COUNT = 6;

const crowd = () => Array.from({ length: READY_COUNT }, () => randomMonster(Math.random));

const loaded = ref(false);
const draft = shallowRef<Monster>(DEFAULT_MONSTER);
const past = shallowRef<Monster[]>([]);
const ready = shallowRef(crowd());
const part = ref<MonsterPart>("body");
const nickname = ref("");
const problem = ref<NicknameProblem | "taken" | null>(null);
const face = ref<MonsterFace>("calm");
const busy = ref(false);
const failed = ref(false);
const field = ref<HTMLInputElement | null>(null);

const group = computed(() => (Object.keys(GROUPS) as Group[]).find((name) => GROUPS[name].includes(part.value)) ?? "shape");
const unsaved = computed(() => {
  const saved = me.value?.profile;
  return !saved || nickname.value.trim() !== saved.nickname || !sameMonster(draft.value, saved.monster);
});

function change(monster: Monster): void {
  past.value = [...past.value, draft.value];
  draft.value = monster;
  face.value = "calm";
}

function undo(): void {
  const previous = past.value.at(-1);
  if (!previous) return;
  past.value = past.value.slice(0, -1);
  draft.value = previous;
  face.value = "calm";
}

function refuse(reason: NicknameProblem | "taken"): void {
  problem.value = reason;
  field.value?.focus();
}

async function save(): Promise<void> {
  failed.value = false;
  const check = checkNickname(nickname.value);
  if (!check.ok) return refuse(check.problem);
  busy.value = true;
  try {
    const profile = await api.saveProfile({ nickname: check.nickname, monster: draft.value });
    if (me.value) me.value = { ...me.value, profile };
    setOwnMonster(profile.monster);
    nickname.value = profile.nickname;
    face.value = "happy";
    toast(t("web.common.saved"));
  } catch (error) {
    if (error instanceof ApiError && error.code === "nickname_taken") refuse("taken");
    else failed.value = true;
  } finally {
    busy.value = false;
  }
}

onMounted(async () => {
  const learner = await loadMe();
  if (learner?.profile) {
    draft.value = learner.profile.monster;
    nickname.value = learner.profile.nickname;
  }
  loaded.value = true;
});
</script>

<style scoped>
.save-bar {
  @apply sticky z-20 flex flex-wrap items-center gap-3 rounded-3xl bg-surface-overlay p-2 shadow-level2;
  bottom: calc(var(--dock-h, 0px) + max(0.5rem, env(safe-area-inset-bottom)));
}

/* A phone on its side has no height to spare: a floating bar would cover the parts being picked. */
@media (max-height: 480px) {
  .save-bar {
    @apply static;
  }
}

/* Tabbing to a control must not leave it under the save bar. */
input,
button {
  scroll-margin-bottom: calc(var(--dock-h, 0px) + 6rem);
}

/* A folder tab: the open one grows out of the panel below it. As wide as its word needs: equal tabs broke the longer
   ones mid-word on small phones ("Обличчя", "Cheveux"). */
.group-tab {
  @apply min-h-12 flex-auto whitespace-nowrap rounded-t-2xl px-0.5 text-sm font-semibold text-ink-muted transition-colors sm:text-base;
}

.group-tab[aria-pressed="true"] {
  @apply bg-surface-muted text-ink;
}

.part-tab {
  @apply -mb-px min-h-12 border-b-[3px] border-transparent text-sm font-semibold text-ink-muted;
}

.part-tab[aria-pressed="true"] {
  @apply border-primary text-primary;
}

.option {
  @apply relative grid min-w-0 cursor-pointer place-items-center rounded-2xl border-2 border-transparent bg-surface px-1 py-3 transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring;
}

button.option {
  @apply bg-surface-muted;
}
</style>
