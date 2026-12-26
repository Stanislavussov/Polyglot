<template>
  <div>
    <p class="text-base text-ink-muted">{{ t("web.monster.intro") }}</p>

    <MonsterLoader v-if="!loaded" :label="t('web.common.loading')" />

    <!-- On a phone: the monster, its parts, then the name; on a wide screen the parts stand beside both. -->
    <form v-else class="mt-6 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]" @submit.prevent="save">
      <div class="card grid place-items-center">
        <MonsterFigure :monster="draft" :face="face" class="my-2 h-44 w-44 sm:h-60 sm:w-60" />
        <div class="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" class="btn-secondary" @click="editor.random">
            <Dices class="size-5" aria-hidden="true" />{{ t("web.monster.random") }}
          </button>
          <button type="button" class="btn-secondary" :disabled="past.length === 0" @click="editor.undo">
            <Undo2 class="size-5" aria-hidden="true" />{{ t("web.monster.undo") }}
          </button>
        </div>
      </div>

      <div class="card lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div class="flex" role="group" :aria-label="t('web.monster.title')">
          <button
            v-for="(parts, name) in PART_GROUPS"
            :key="name"
            type="button"
            class="group-tab"
            :aria-pressed="parts.includes(part)"
            @click="editor.open(parts[0]!)"
          >
            {{ t(`web.monster.group.${name}`) }}
          </button>
        </div>
        <div class="rounded-b-2xl bg-surface-muted px-3 pb-3 sm:px-4 sm:pb-4">
          <div class="flex flex-wrap gap-x-5 border-b border-line" role="group" :aria-label="t(`web.monster.group.${group}`)">
            <button v-for="name in PART_GROUPS[group]" :key="name" type="button" class="part-tab" :aria-pressed="part === name" @click="editor.open(name)">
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
                  @change="editor.change({ ...draft, [part]: option })"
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
        />
        <p id="nickname-hint" class="mt-2 text-sm" :class="problem ? 'text-danger' : 'text-ink-muted'" aria-live="polite">
          {{ t(problem ? `web.monster.problem.${problem}` : "web.monster.nicknameHint") }}
        </p>
      </div>

      <div class="card lg:col-span-2">
        <h2 class="text-xl font-bold">{{ t("web.monster.ready") }}</h2>
        <div class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3">
          <button v-for="(monster, index) in ready" :key="index" type="button" class="option" :aria-label="t('web.monster.take', { n: index + 1 })" @click="editor.change(monster)">
            <MonsterFigure :monster="monster" class="h-20 w-full" />
          </button>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="btn-secondary" @click="editor.moreReady">
            <RefreshCw class="size-5" aria-hidden="true" />{{ t("web.monster.more") }}
          </button>
          <button type="button" class="btn-secondary" :disabled="sameMonster(draft, DEFAULT_MONSTER)" @click="editor.change(DEFAULT_MONSTER)">
            {{ t("web.monster.default") }}
          </button>
        </div>
      </div>

      <!-- One Save for the monster and the name together, in reach from any part of the page: inside the name's card it read as saving only the name. -->
      <div class="floating-bar lg:col-span-2 lg:w-96 lg:justify-self-center">
        <!-- On a phone the big monster scrolls away: this one shows each change and is glad when it is saved. -->
        <MonsterFigure :monster="draft" :face="face" class="ml-2 size-11 shrink-0 lg:hidden" />
        <button type="submit" class="btn-primary flex-1" :disabled="busy || !unsaved">
          <Check v-if="!unsaved" class="size-5" aria-hidden="true" />{{ t(unsaved ? "web.monster.save" : "web.common.saved") }}
        </button>
        <p v-if="failed" role="alert" class="w-full px-2 text-center text-sm text-danger">{{ t("web.common.error") }}</p>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { DEFAULT_MONSTER, MONSTER_PARTS, type MonsterPart } from "@polyglot/core/learner-profile";
import { Check, Dices, RefreshCw, Undo2 } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { createMonsterEditor, groupOf, PART_GROUPS } from "../client/monster-editor";
import { sameMonster } from "../client/own-monster";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";

const emit = defineEmits<{ saved: [] }>();

// Too small to tell apart on a whole monster. Earrings are not here: they hang outside the face.
const CLOSE_UP: ReadonlySet<MonsterPart> = new Set(["eyes", "brows", "nose", "mouth", "mark", "glasses"]);

const editor = useScreen(createMonsterEditor);
const { loaded, draft, past, ready, part, problem, face, busy, failed } = fieldsOf(editor);
const nickname = computed({ get: () => editor.get().nickname, set: editor.name });
const group = computed(() => groupOf(part.value));
const unsaved = computed(editor.unsaved);
const field = ref<HTMLInputElement | null>(null);

async function save(): Promise<void> {
  const outcome = await editor.save();
  if (outcome === "saved") emit("saved");
  if (outcome === "refused") field.value?.focus();
}

onMounted(editor.load);
</script>

<style scoped>
/* Tabbing to a control must not leave it under the save bar. */
input,
button {
  scroll-margin-bottom: calc(var(--dock-h, 0px) + 6rem);
}

/* A folder tab: the open one grows out of the panel below it. As wide as its word needs: equal tabs broke the longer
   ones mid-word on small phones ("Обличчя", "Cheveux"). */
.group-tab {
  @apply min-h-12 flex-auto whitespace-nowrap rounded-t-2xl px-0.5 text-sm font-semibold text-ink-muted transition-colors max-[359px]:px-0 max-[359px]:tracking-tighter sm:text-base;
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
