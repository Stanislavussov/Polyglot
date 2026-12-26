<template>
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.climb.invite") }}</template>
    <p class="text-base">{{ t("web.climb.sees") }}</p>
    <p v-if="failed" role="alert" class="mt-4 text-sm text-danger">{{ t("web.common.error") }}</p>
    <MonsterLoader v-else-if="!friends" :label="t('web.common.loading')" />
    <template v-else>
      <ul v-if="friends.length" class="mt-4">
        <PersonRow v-for="friend in friends" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster">
          <!-- Still focusable once asked: a disabled button would drop the keyboard back to the top of the page. -->
          <button
            type="button"
            class="btn-secondary min-w-36"
            :aria-disabled="asked.has(friend.id)"
            :aria-label="`${t(asked.has(friend.id) ? 'web.friends.sent' : 'web.climb.ask')}: ${friend.nickname}`"
            @click="invite.ask(friend)"
          >
            <component :is="asked.has(friend.id) ? Check : UserPlus" class="size-5" aria-hidden="true" />
            {{ t(asked.has(friend.id) ? "web.friends.sent" : "web.climb.ask") }}
          </button>
        </PersonRow>
      </ul>
      <p class="mt-4 text-base text-ink-muted">{{ t("web.climb.linkText") }}</p>
      <ShareLinks class="mt-3" :link="link" :message="t('web.climb.message')" :failed="linkFailed" />
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Check, UserPlus } from "lucide-vue-next";
import { watch } from "vue";
import { createClimbInvite } from "../client/climb-invite";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PersonRow from "./PersonRow.vue";
import ShareLinks from "./ShareLinks.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const invite = useScreen(createClimbInvite);
const { asked, failed, friends, link, linkFailed } = fieldsOf(invite);
watch(
  () => props.open,
  (open) => {
    if (open) invite.open();
  },
);
</script>
