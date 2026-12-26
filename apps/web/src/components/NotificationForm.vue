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
            @click="chooseChannel(channel)"
          >
            {{ t(`web.notif.channel.${channel}`) }}
          </button>
        </div>
        <p v-if="!appCanNotify" class="mt-2 text-sm text-ink-muted">{{ t("web.notif.channelInstallHint") }}</p>
        <p v-else-if="permissionDenied" class="mt-2 text-sm text-ink-muted">{{ t("web.notif.channelDenied") }}</p>
      </fieldset>

      <fieldset>
        <legend class="mb-1 text-sm font-medium">{{ t("web.notif.times") }}</legend>
        <p class="mb-2 text-sm text-ink-muted">{{ t("web.notif.timesHint", { max: notif.options.maxTimes }) }}</p>
        <!-- The chosen times as chips plus one "add" list: a grid of 48 buttons buried the two that mattered. -->
        <ul class="flex flex-wrap gap-2">
          <li v-for="slot in sortedTimes" :key="slot">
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

      <div v-if="!study && sendsDeck">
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
          :value="typedTopic ?? notif.context ?? ''"
          class="field min-h-24"
          maxlength="500"
          aria-describedby="notif-context-hint"
          @input="typedTopic = ($event.target as HTMLTextAreaElement).value"
          @change="saveTopic"
        />
      </div>
    </template>

    <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(failed) }}</p>
    <p v-else-if="saved" role="status" class="text-sm text-primary-soft-fg">{{ t("web.common.saved") }}</p>
  </div>
</template>

<script lang="ts">
/** The topic as typed, until the server has it: outside the component, so a failed save does not lose it with the sheet. */
const typedTopic = ref<string | null>(null);
</script>

<script setup lang="ts">
import { browserZone } from "../lib/browser-zone";
import { X } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref } from "vue";
import { t } from "../lib/i18n";
import { reminders as notif, saveNotifications } from "../lib/settings-store";
import { toastFailure } from "../lib/toast";
import AppSelect from "./AppSelect.vue";
import { dismissOffer, isStandalone, pushPermission, pushSupported, subscribeThisDevice } from "../lib/push";
import type { NotificationChannel, NotificationPatch, NotificationType } from "../lib/types";

/** `study`: on the Ascent, where the reminder is of the day's plan; which words come at the other times is left to Settings. */
const props = defineProps<{ study?: boolean }>();
/** The sheet can open over the page that has the form in it, and a label must not name the other one's field. */
const prefix = props.study ? "study" : "notif";

// The bot's grid: every half hour of the day.
const SLOTS = Array.from({ length: 48 }, (_, slot) => {
  const minutes = slot * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

const CHANNELS: NotificationChannel[] = ["bot", "web"];
// Only an app opened from the home screen can receive pushes on iOS, so a browser tab never offers it.
const appCanNotify = isStandalone() && pushSupported();
const permissionDenied = ref(appCanNotify && pushPermission() === "denied");

async function chooseChannel(channel: NotificationChannel): Promise<void> {
  if (channel === notif.value?.channel) return;
  if (channel === "bot") {
    dismissOffer();
    return save({ channel });
  }
  const key = notif.value?.pushPublicKey;
  if (!key) return;
  subscribing.value = true;
  failed.value = null;
  try {
    const subscribed = await subscribeThisDevice(key, false);
    permissionDenied.value = !subscribed;
    if (!subscribed) return;
  } catch {
    failed.value = "web.common.error";
    return;
  } finally {
    subscribing.value = false;
  }
  await save({ channel });
}

const subscribing = ref(false);
const saved = ref(false);
const failed = ref<"web.common.error" | "web.notif.notSaved" | null>(null);

// Contextual and expressions reminders bring AI content, never a deck, so the deck size does nothing for them.
const sendsDeck = computed(() => notif.value?.type !== "contextual" && notif.value?.type !== "expressions");

const deviceZone = browserZone();

const timezones = computed(() => {
  const current = notif.value?.timezone ?? "UTC";
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return [...new Set([current, ...(deviceZone ? [deviceZone] : []), "UTC", ...all])];
});

const sortedTimes = computed(() => [...(notif.value?.times ?? [])].sort());
const freeSlots = computed(() =>
  SLOTS.filter((slot) => !notif.value?.times.includes(slot)).map((slot) => ({ value: slot, label: slot })),
);

const typeOptions = computed(() =>
  (notif.value?.options.types ?? []).map((type) => ({ value: type, label: t(`web.notif.type.${type}`) })),
);
const batchOptions = computed(() => (notif.value?.options.batchSizes ?? []).map((size) => ({ value: String(size), label: String(size) })));
const timezoneOptions = computed(() => timezones.value.map((zone) => ({ value: zone, label: zone })));

// The last time cannot be removed: an empty schedule means "not configured", as in the bot.
function canToggle(slot: string): boolean {
  const times = notif.value?.times ?? [];
  if (times.includes(slot)) return times.length > 1;
  return times.length < (notif.value?.options.maxTimes ?? 0);
}

function toggleTime(slot: string): void {
  const times = notif.value?.times ?? [];
  void save({ times: times.includes(slot) ? times.filter((time) => time !== slot) : [...times, slot] });
}

let closed = false;

/** Shown as saved at once; a refusal after the sheet has closed is told over the page. */
async function save(patch: NotificationPatch): Promise<void> {
  saved.value = true;
  failed.value = null;
  try {
    await saveNotifications(patch);
    if (patch.context !== undefined && topicOf(typedTopic.value) === patch.context) typedTopic.value = null;
  } catch {
    saved.value = false;
    failed.value = "web.notif.notSaved";
    if (closed) toastFailure(t("web.notif.notSaved"));
  }
}

const topicOf = (text: string | null): string | null => text?.trim() || null;

function saveTopic(): void {
  if (typedTopic.value === null || !notif.value) return;
  const context = topicOf(typedTopic.value);
  if (context !== notif.value.context) void save({ context });
}

// Escape or a pull down closes the sheet with the cursor still in the box, and then no `change` comes.
onBeforeUnmount(() => {
  closed = true;
  saveTopic();
});
</script>
