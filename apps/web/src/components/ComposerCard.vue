<template>
  <!-- The one text box pattern, a roomy field as in DeepL, with its tools in a row under the text: translate, asking about a word, the mentor and the
       grammar check share it, so typing feels the same everywhere. It sits in the page flow (top, or under the mentor chat),
       never docked: nothing has to follow the phone keyboard, so nothing breaks when a browser misreports it. -->
  <form @submit.prevent="send">
    <div
      class="composer"
      @click="focusField"
    >
      <label class="sr-only" :for="id">{{ label ?? placeholder }}</label>
      <!-- While a voice note is recorded or read, the wave takes the text's place; the box keeps its height. -->
      <div v-if="voice" class="flex min-h-32 items-center px-2 py-2 md:min-h-20">
        <VoiceWave
          :level="composer.level"
          :processing="voice === 'reading'"
          :label="t(voice === 'reading' ? 'web.voice.processing' : 'web.voice.listening')"
        />
      </div>
      <div v-show="!voice" class="relative">
        <textarea
          :id="id"
          :class="{ 'pr-12': canPaste || modelValue !== '' }"
          ref="el"
          :value="modelValue"
          class="block max-h-[40dvh] min-h-32 w-full resize-none bg-transparent px-2 py-2.5 text-base text-ink placeholder:text-ink-muted focus:outline-none md:min-h-20"
          rows="1"
          :maxlength="maxLength"
          :placeholder="placeholder"
          enterkeyhint="send"
          @input="onInput"
          @keydown="onKeydown"
          @beforeinput="onBeforeInput"
        />
        <!-- One corner, one job at a time: paste while the box is empty (phones bury it in a long-press menu), clear once
             there is text. -->
        <button
          v-if="modelValue !== ''"
          type="button"
          class="absolute right-0 top-0 grid size-11 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          :aria-label="t('web.translate.clear')"
          :title="t('web.translate.clear')"
          @mousedown.prevent
          @click="clear"
        >
          <X class="size-5" aria-hidden="true" />
        </button>
        <button
          v-else-if="canPaste"
          type="button"
          class="absolute right-0 top-0 grid size-11 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          :aria-label="t('web.composer.paste')"
          :title="t('web.composer.paste')"
          @mousedown.prevent
          @click="paste"
        >
          <ClipboardPaste class="size-5" aria-hidden="true" />
        </button>
      </div>
      <div class="flex items-center gap-1 sm:gap-2">
        <slot name="tools" :voice-busy="voice !== null" />
        <!-- Idle: the mic. Recording: Stop puts the words into the box to check first; the send button sends at once. -->
        <VoiceButton
          v-if="client.microphone.get().available"
          :access="featureAccess('voiceInput')"
          :recording="voice === 'recording'"
          :disabled="busy || voice === 'reading'"
          @start="composer.record()"
          @stop="finishVoice(false)"
          @locked="showPlansFor"
        />
        <!-- mousedown.prevent: a tap must not pull focus off the text box — the button turns disabled while busy,
             the browser then drops focus to <body>, and on phones the keyboard would fold mid-answer. -->
        <!-- A long answer can be stopped: the send button turns into stop for as long as the request runs. -->
        <button
          v-if="cancellable && busy"
          type="button"
          class="btn-secondary ml-auto size-11 shrink-0 !p-0"
          :aria-label="t('web.composer.stop')"
          :title="t('web.composer.stop')"
          @mousedown.prevent
          @click="emit('cancel')"
        >
          <Square class="size-4 fill-current" aria-hidden="true" />
        </button>
        <button
          v-else
          type="submit"
          class="btn-primary ml-auto size-11 shrink-0 !p-0"
          :class="working && 'disabled:!bg-primary'"
          :aria-label="working ? t('web.translate.working') : submitLabel"
          :title="working ? t('web.translate.working') : submitLabel"
          :disabled="!canSend"
          @mousedown.prevent
        >
          <LoaderCircle v-if="working" class="size-5 animate-spin" aria-hidden="true" />
          <ArrowUp v-else class="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
    <slot />
    <!-- Errors and questions about what was typed sit right by the box. -->
    <div class="mt-4 space-y-2 empty:hidden" aria-live="polite">
      <p v-if="error" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
        {{ t(error.key, error.params) }}
      </p>
      <slot name="notice" />
    </div>
  </form>
</template>

<script setup lang="ts">
import { ArrowUp, ClipboardPaste, LoaderCircle, X } from "lucide-vue-next";
import { computed, nextTick, onMounted, useTemplateRef, watch } from "vue";
import { createComposer, joinSpoken } from "../client/composer";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { featureAccess, showPlansFor } from "../vue/paid-features";
import { fieldsOf, useScreen } from "../vue/use-screen";
import VoiceButton from "./VoiceButton.vue";
import VoiceWave from "./VoiceWave.vue";

const props = defineProps<{
  id: string;
  modelValue: string;
  placeholder: string;
  /** Names the box when the placeholder is only an example of what to write. */
  label?: string;
  submitLabel: string;
  maxLength: number;
  busy: boolean;
  /** Offers a stop button while busy; the parent aborts its own request on `cancel`. */
  cancellable?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string]; submit: []; cancel: [] }>();

const el = useTemplateRef<HTMLTextAreaElement>("el");
defineExpose({ el });

const composer = useScreen(createComposer);
const { voice, error } = fieldsOf(composer);

const working = computed(() => props.busy || voice.value === "reading");
const canSend = computed(() => voice.value === "recording" || (!working.value && props.modelValue.trim() !== ""));

function send(): void {
  if (voice.value === "recording") void finishVoice(true);
  else if (canSend.value) emit("submit");
}

// The words join what was typed, so a misheard word can be fixed before sending; the send button skips that step.
async function finishVoice(sendNow: boolean): Promise<void> {
  const spoken = await composer.finish();
  if (spoken === null) return;
  emit("update:modelValue", joinSpoken(props.modelValue, spoken, props.maxLength));
  // A tick first: a parent holding the text through its own v-model sees the words only after the next render.
  if (sendNow) {
    await nextTick();
    emit("submit");
  } else el.value?.focus();
}

function clear(): void {
  emit("update:modelValue", "");
  el.value?.focus();
}

const canPaste = composer.canPaste();

async function paste(): Promise<void> {
  const text = await composer.paste(props.maxLength);
  if (text !== "") emit("update:modelValue", text);
  el.value?.focus();
}

function focusField(event: MouseEvent): void {
  if (event.target === event.currentTarget) el.value?.focus();
}

function onInput(event: Event): void {
  emit("update:modelValue", (event.target as HTMLTextAreaElement).value);
}

// The box grows with the text up to its max height, then scrolls — like a chat app's.
function fit(): void {
  const field = el.value;
  if (!field) return;
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight}px`;
}
watch(
  () => props.modelValue,
  () => void nextTick(fit),
);

// Enter sends, Shift+Enter breaks the line, Escape clears.
let shiftEnter = false;
function onKeydown(event: KeyboardEvent): void {
  // An IME uses Escape to drop its candidate list; clearing the box as well would lose the whole word.
  if (event.key === "Escape" && !event.isComposing) {
    clear();
  } else if (event.key === "Enter") {
    shiftEnter = event.shiftKey;
    if (!event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send();
    }
  }
}

// Android keyboards report Enter as part of the word being typed (isComposing, or no key at all), so keydown
// misses it and a line break would land in the text; the line break itself is what reaches us there.
function onBeforeInput(event: InputEvent): void {
  if (event.inputType !== "insertLineBreak" && event.inputType !== "insertParagraph") return;
  if (shiftEnter) {
    shiftEnter = false;
    return;
  }
  event.preventDefault();
  send();
}

onMounted(fit);
</script>
