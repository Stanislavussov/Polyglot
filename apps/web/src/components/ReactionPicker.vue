<template>
  <!-- The usual five at once, and every other emoji behind "+". Picking the same one again takes it back. -->
  <PopoverRoot v-model:open="open">
    <PopoverTrigger class="btn-icon" :aria-label="t('web.friends.react')" :title="t('web.friends.react')">
      <SmilePlus class="size-5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent align="start" :side-offset="8" :collision-padding="16" class="menu z-50 p-2">
        <EmojiPicker v-if="all" :model-value="reaction" first="faces" @update:model-value="pick" />
        <div v-else class="flex">
          <button
            v-for="emoji in QUICK"
            :key="emoji"
            type="button"
            :class="['state-layer grid size-11 place-items-center rounded-full text-2xl', emoji === reaction && 'bg-primary-soft']"
            :aria-label="emoji"
            :aria-pressed="emoji === reaction"
            @click="pick(emoji)"
          >
            {{ emoji }}
          </button>
          <button
            type="button"
            class="state-layer grid size-11 place-items-center rounded-full"
            :aria-label="t('web.friends.otherEmoji')"
            :title="t('web.friends.otherEmoji')"
            @click="all = true"
          >
            <Plus class="size-5" aria-hidden="true" />
          </button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import { Plus, SmilePlus } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { ref, watch } from "vue";
import { t } from "../lib/i18n";
import EmojiPicker from "./EmojiPicker.vue";

const QUICK = ["👍", "😂", "🤯", "😮", "❤️"];

const props = defineProps<{ reaction: string | null }>();
const emit = defineEmits<{ react: [reaction: string | null] }>();

const open = ref(false);
const all = ref(false);
watch(open, (now) => {
  if (now) all.value = false;
});

function pick(emoji: string | null): void {
  open.value = false;
  emit("react", emoji === props.reaction ? null : emoji);
}
</script>
