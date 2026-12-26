<template>
  <!-- Friends on the same climb. The picture shows their faces; here is the same in words, and the way to call one more. -->
  <article v-if="companions" class="card" aria-labelledby="path-together">
    <h2 id="path-together" ref="title" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.climb.title") }}</h2>
    <p v-if="companions.length === 0" class="mt-2 max-w-prose text-base text-ink-muted">{{ t("web.climb.text") }}</p>
    <ClimbAsks class="mt-4" @answered="title?.focus()" />
    <ul v-if="others.length" class="mt-2">
      <PersonRow v-for="friend in others" :key="friend.id" :nickname="friend.nickname" :monster="friend.monster" :note="noteOf(friend)" :href="`/friends/profile/?with=${friend.id}`">
        <ActionMenu :actions="[leaving(friend)]" />
      </PersonRow>
    </ul>
    <button type="button" class="btn-secondary mt-4" @click="inviting = true"><UserPlus class="size-5" aria-hidden="true" />{{ t("web.climb.invite") }}</button>
    <ClimbInviteSheet :open="inviting" @close="inviting = false" />
  </article>
</template>

<script setup lang="ts">
import { UserMinus, UserPlus } from "lucide-vue-next";
import { computed, ref } from "vue";
import type { BarAction } from "../lib/action-bar";
import { climbAlone, companions, loadCompanions, placeFor } from "../lib/climb-together";
import { useFriendNews } from "../lib/friend-news";
import { t } from "../lib/i18n";
import { languageName } from "../lib/settings-store";
import type { Companion } from "../lib/types";
import ActionMenu from "./ActionMenu.vue";
import ClimbAsks from "./ClimbAsks.vue";
import ClimbInviteSheet from "./ClimbInviteSheet.vue";
import PersonRow from "./PersonRow.vue";

const props = defineProps<{ lang: string }>();

const inviting = ref(false);
const title = ref<HTMLElement | null>(null);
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
    void climbAlone(friend.id);
    // The row is gone, and the closing menu hands the focus back to it: the heading takes it after that.
    setTimeout(() => title.value?.focus(), 50);
  },
});

useFriendNews(() => void loadCompanions());
</script>
