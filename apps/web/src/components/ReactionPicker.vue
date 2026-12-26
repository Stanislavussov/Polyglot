<template>
  <!-- The last used five at once, and every other emoji behind "+". Picking the same one again takes it back. -->
  <PopoverRoot v-model:open="open">
    <PopoverTrigger ref="button" class="btn-icon" :aria-label="t('web.friends.react')" :title="t('web.friends.react')">
      <SmilePlus class="size-5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent v-bind="all ? spot : { sideOffset: 8, collisionPadding: 16 }" align="start" :class="['menu z-50', all ? 'p-3' : 'p-2']">
        <EmojiPicker v-if="all" :model-value="reaction" @update:model-value="pick" />
        <div v-else class="flex">
          <button
            v-for="emoji in quick"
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
            @click="showAll"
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
import { nextTick, ref, watch } from "vue";
import { EMOJI_POPOVER_HEIGHT } from "../lib/emoji-set";
import { t } from "../vue/i18n";
import { createRecentReactions } from "../client/recent-reactions";
import { useScreen } from "../vue/use-screen";
import { visibleSpot } from "../dom/visible-spot";
import EmojiPicker from "./EmojiPicker.vue";

const props = defineProps<{ reaction: string | null }>();
const emit = defineEmits<{ react: [reaction: string | null] }>();

const reactions = useScreen(createRecentReactions);
const open = ref(false);
const all = ref(false);
const button = ref<InstanceType<typeof PopoverTrigger> | null>(null);
const spot = visibleSpot(() => button.value?.$el, EMOJI_POPOVER_HEIGHT);
const quick = ref<string[]>([]);
watch(open, (now) => {
  if (!now) return;
  all.value = false;
  // Read on opening only, so the row never reorders under the finger.
  quick.value = reactions.quick();
});

// "+" goes away with the quick row, and the focus on it would go too.
async function showAll(event: MouseEvent): Promise<void> {
  const popover = (event.currentTarget as HTMLElement).closest<HTMLElement>("[role=dialog]");
  all.value = true;
  await nextTick();
  popover?.focus({ preventScroll: true });
}

function pick(emoji: string | null): void {
  open.value = false;
  const next = emoji === props.reaction ? null : emoji;
  if (next) reactions.remember(next);
  emit("react", next);
}
</script>
