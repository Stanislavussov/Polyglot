<template>
  <!-- Friends on the same climb. The picture shows their faces; here is the same in words, and the way to call one more. -->
  <CardFold v-if="companions" id="plan-together" v-model:open="open" class="py-1" plain :icon="Users" :label="t('web.climb.title')">
    <p v-if="companions.length === 0" class="max-w-prose text-base text-ink-muted">{{ t("web.climb.text") }}</p>
    <ClimbAsks quiet class="mt-2" @answered="focusRow" />
    <ul v-if="others.length" class="mt-2">
      <PersonRow v-for="friend in others" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster" :note="noteOf(friend)" :href="`/friends/profile/?with=${friend.id}`">
        <ActionMenu :actions="[leaving(friend)]" />
      </PersonRow>
    </ul>
    <button type="button" class="btn-secondary mt-4" @click="inviting = true"><UserPlus class="size-5" aria-hidden="true" />{{ t("web.climb.invite") }}</button>
    <ClimbInviteSheet :open="inviting" @close="inviting = false" />
  </CardFold>
</template>

<script setup lang="ts">
import { UserMinus, UserPlus, Users } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { BarAction } from "../vue/action-bar";
import { placeFor } from "../lib/climb-together";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { languageName } from "../vue/settings";
import type { Companion } from "../lib/types";
import ActionMenu from "./ActionMenu.vue";
import CardFold from "./CardFold.vue";
import ClimbAsks from "./ClimbAsks.vue";
import ClimbInviteSheet from "./ClimbInviteSheet.vue";
import PersonRow from "./PersonRow.vue";

const props = defineProps<{ lang: string }>();

const { climbTogether, friendNews } = client;
const companions = computed(() => climbTogether.get().companions);
const inviting = ref(false);
const open = ref(false);
/** Folded, but someone waiting for an answer must not be missed. */
watch(
  () => companions.value?.some(({ state }) => state === "asks"),
  (asked) => {
    if (asked) open.value = true;
  },
  { immediate: true },
);
const focusRow = (): void => document.querySelector<HTMLElement>("#plan-together > summary")?.focus();
const others = computed(() => (companions.value ?? []).filter(({ state }) => state !== "asks"));

function noteOf(friend: Companion): string {
  if (friend.state === "asked") return t("web.climb.waiting");
  const place = placeFor(friend, props.lang);
  const where = place ? `${languageName(place.lang)}, ${place.level}` : t("web.climb.notBegun");
  return friend.climb?.studiedToday ? `${where}. ${t("web.climb.today")}` : where;
}

const leaving = (friend: Companion): BarAction => ({
  key: "leave",
  label: t(friend.state === "asked" ? "web.friends.cancel" : "web.climb.leave"),
  icon: UserMinus,
  onSelect: () => {
    void climbTogether.alone(friend.id);
    // The row is gone, and the closing menu hands the focus back to it: the row above takes it after that.
    setTimeout(focusRow, 50);
  },
});

onBeforeUnmount(friendNews.subscribe(() => void climbTogether.load()));
</script>
