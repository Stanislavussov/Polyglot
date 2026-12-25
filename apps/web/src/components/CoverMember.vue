<template>
  <!-- A member's monster on the team cover: a tap tells who it is, and leads to the page the learner has with them. -->
  <PopoverRoot>
    <PopoverTrigger
      v-bind="$attrs"
      :aria-label="person.nickname"
      class="group rounded-2xl [-webkit-tap-highlight-color:transparent] focus-visible:outline-offset-0"
    >
      <MonsterFigure
        :monster="person.monster"
        face="happy"
        class="block h-14 w-full transition-transform group-hover:-translate-y-1 group-active:scale-90 sm:h-20"
      />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent :side-offset="8" :collision-padding="16" :aria-label="person.nickname" class="menu z-30 w-72 max-w-[calc(100vw-2rem)] p-4">
        <div class="flex items-center gap-3">
          <span class="grid size-12 shrink-0 place-items-center rounded-full bg-surface-muted"><MonsterFigure :monster="person.monster" class="size-8" /></span>
          <div class="min-w-0 flex-1">
            <p class="break-words text-base font-semibold">{{ person.nickname }}</p>
            <p class="text-sm text-ink-muted">{{ t(`web.friends.relation.${person.relation}`) }}</p>
          </div>
        </div>
        <a v-if="page" :href="page.href" class="btn-primary mt-4 w-full">
          <component :is="page.icon" class="size-5" aria-hidden="true" />{{ t(page.label) }}
        </a>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import { Smile, UserRound } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { computed } from "vue";
import { t } from "../lib/i18n";
import type { CoverPerson } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";

defineOptions({ inheritAttrs: false });
const props = defineProps<{ person: CoverPerson }>();

const page = computed(() => {
  const { relation, id } = props.person;
  if (relation === "me") return { href: "/monster/", label: "web.monster.title", icon: Smile };
  // A profile opens to friends alone.
  return relation === "friend" ? { href: `/friends/profile/?with=${id}`, label: "web.friends.profile", icon: UserRound } : null;
});
</script>
