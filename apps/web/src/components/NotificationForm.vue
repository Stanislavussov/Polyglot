<template>
  <!-- When and what reminders come: in Settings, over the page as one of the first steps, and on the Ascent. -->
  <div v-if="notif" class="space-y-6">
    <p class="text-sm text-ink-muted">{{ t(study ? "web.path.remindersHint" : "web.notif.hint") }}</p>

    <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
      <input type="checkbox" role="switch" class="switch" :checked="notif.enabled" @change="save({ enabled: !notif.enabled })" />
      {{ t("web.notif.enabled") }}
    </label>

    <template v-if="notif.enabled">
      <fieldset v-if="notif.pushPublicKey">
        <legend class="mb-2 text-sm font-medium">{{ t("web.notif.channel") }}</legend>
        <div class="grid grid-cols-2 gap-2 sm:max-w-sm">
          <button
            v-for="channel in CHANNELS"
            :key="channel"
            type="button"
            :aria-pressed="notif.channel === channel"
            :disabled="subscribing || (channel === 'web' && !appCanNotify)"
            class="filter-chip !px-3"
            @click="form.chooseChannel(channel)"
          >
            {{ t(`web.notif.channel.${channel}`) }}
          </button>
        </div>
        <p v-if="!appCanNotify" class="mt-2 text-sm text-ink-muted">{{ t("web.notif.channelInstallHint") }}</p>
        <p v-else-if="denied" class="mt-2 text-sm text-ink-muted">{{ t("web.notif.channelDenied") }}</p>
      </fieldset>

      <fieldset>
        <legend class="mb-1 text-sm font-medium">{{ t("web.notif.times") }}</legend>
        <p class="mb-2 text-sm text-ink-muted">{{ t("web.notif.timesHint", { max: notif.options.maxTimes }) }}</p>
        <!-- The chosen times as chips plus one "add" list: a grid of 48 buttons buried the two that mattered. -->
        <ul class="flex flex-wrap gap-2">
          <li v-for="slot in form.times()" :key="slot">
            <button
              type="button"
              class="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-soft px-4 text-sm font-semibold tabular-nums text-primary-soft-fg disabled:opacity-50"
              :disabled="!canToggle(slot)"
              :aria-label="t('web.notif.removeTime', { time: slot })"
              @click="toggleTime(slot)"
            >
              {{ slot }}<X v-if="canToggle(slot)" class="size-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <div v-if="notif.times.length < notif.options.maxTimes" class="mt-3 max-w-xs">
          <AppSelect
            :id="`${prefix}-add-time`"
            :model-value="undefined"
            :options="freeSlots"
            :placeholder="t('web.notif.addTime')"
            @update:model-value="toggleTime"
          />
        </div>
      </fieldset>

      <div v-if="!study">
        <label class="mb-1 block text-sm font-medium" for="notif-type">{{ t("web.notif.type") }}</label>
        <AppSelect id="notif-type" :model-value="notif.type" :options="typeOptions" @update:model-value="(value) => save({ type: value as NotificationType })" />
      </div>

      <div v-if="!study && sendsDeck(notif)">
        <label class="mb-1 block text-sm font-medium" for="notif-batch">{{ t("web.notif.batch") }}</label>
        <AppSelect id="notif-batch" :model-value="String(notif.batchSize)" :options="batchOptions" @update:model-value="(value) => save({ batchSize: Number(value) })" />
      </div>

      <div>
        <label class="mb-1 block text-sm font-medium" :for="`${prefix}-tz`">{{ t("web.notif.timezone") }}</label>
        <AppSelect :id="`${prefix}-tz`" :model-value="notif.timezone" :options="timezoneOptions" @update:model-value="(value) => save({ timezone: value })" />
        <!-- Reminders kept arriving at UTC hours for learners who never opened this list. -->
        <button
          v-if="deviceZone && notif.timezone !== deviceZone"
          type="button"
          class="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline"
          @click="save({ timezone: deviceZone })"
        >
          {{ t("web.notif.useMyZone", { zone: deviceZone }) }}
        </button>
      </div>

      <div v-if="!study && notif.type === 'contextual'">
        <label class="mb-1 block text-sm font-medium" for="notif-context">{{ t("web.notif.context") }}</label>
        <p id="notif-context-hint" class="mb-2 text-sm text-ink-muted">{{ t("web.notif.contextHint") }}</p>
        <textarea
          id="notif-context"
          :value="form.topic()"
          class="field min-h-24"
          maxlength="500"
          aria-describedby="notif-context-hint"
          @input="form.typeTopic(($event.target as HTMLTextAreaElement).value)"
          @change="form.saveTopic"
        />
      </div>
    </template>

    <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(failed) }}</p>
    <p v-else-if="saved" role="status" class="text-sm text-primary-soft-fg">{{ t("web.common.saved") }}</p>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { computed } from "vue";
import { createRemindersForm, sendsDeck } from "../client/reminders-form";
import type { NotificationChannel, NotificationType } from "../lib/types";
import { t } from "../vue/i18n";
import { reminders as notif } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";

/** `study`: on the Ascent, where the reminder is of the day's plan; which words come at the other times is left to Settings. */
const props = defineProps<{ study?: boolean }>();
/** The sheet can open over the page that has the form in it, and a label must not name the other one's field. */
const prefix = props.study ? "study" : "notif";

const CHANNELS: NotificationChannel[] = ["bot", "web"];

const form = useScreen(createRemindersForm);
const { appCanNotify, deviceZone, save, canToggle, toggleTime } = form;
const { subscribing, denied, saved, failed } = fieldsOf(form);

const asOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
const freeSlots = computed(() => asOptions(form.freeSlots()));
const typeOptions = computed(() =>
  (notif.value?.options.types ?? []).map((type) => ({ value: type, label: t(`web.notif.type.${type}`) })),
);
const batchOptions = computed(() => asOptions((notif.value?.options.batchSizes ?? []).map(String)));
const timezoneOptions = computed(() => asOptions(form.zones()));
</script>
