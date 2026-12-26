<template>
  <BottomSheet :open="open" @close="emit('close')" @close-auto-focus="(event) => emit('closeAutoFocus', event)">
    <template #title>{{ t("web.plan.off.title") }}</template>
    <form id="renewal-off-form" class="space-y-6" @submit.prevent="turnOff">
      <p class="text-base">{{ t("web.plan.off.body", { plan, date: until }) }}</p>

      <fieldset aria-describedby="renewal-off-optional">
        <legend class="text-base font-semibold">{{ t("web.plan.off.ask") }}</legend>
        <p id="renewal-off-optional" class="mb-3 mt-1 text-sm text-ink-muted">{{ t("web.plan.off.optional") }}</p>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label v-for="option in RENEWAL_OFF_REASONS" :key="option" class="choice gap-2">
            <input v-model="reason" type="radio" name="renewal-off-reason" class="size-5 shrink-0" :value="option" />
            <span class="min-w-0">{{ t(`web.plan.off.reason.${option}`) }}</span>
          </label>
        </div>
      </fieldset>

      <div>
        <label class="mb-2 block text-sm font-medium" for="renewal-off-comment">{{ t("web.plan.off.comment") }}</label>
        <textarea id="renewal-off-comment" v-model="comment" class="field min-h-24" :maxlength="MAX_COMMENT_LENGTH" />
      </div>
    </form>
    <template #footer>
      <p v-if="failed" role="alert" class="mb-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="submit" form="renewal-off-form" class="btn-danger" :aria-busy="sending">{{ t("web.plan.renewalTurnOff") }}</button>
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t("web.plan.off.keep") }}</button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { createRenewalOff } from "../client/plan";
import { RENEWAL_OFF_REASONS } from "../lib/renewal-off";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";

const MAX_COMMENT_LENGTH = 2000;

const props = defineProps<{ open: boolean; plan: string; until: string }>();
const emit = defineEmits<{ close: []; switched: [renews: boolean]; closeAutoFocus: [event: Event] }>();

const screen = useScreen(createRenewalOff);
const { sending, failed } = fieldsOf(screen);
const reason = computed({ get: () => screen.get().reason, set: (picked) => screen.write({ reason: picked }) });
const comment = computed({ get: () => screen.get().comment, set: (text) => screen.write({ comment: text }) });

watch(
  () => props.open,
  (open) => {
    if (open) screen.begin();
  },
);

async function turnOff(): Promise<void> {
  const renews = await screen.turnOff(props.plan);
  if (renews === null) return;
  emit("switched", renews);
  emit("close");
}
</script>
