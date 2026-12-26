<template>
  <div ref="row" class="flex min-w-0 flex-1 items-center gap-2">
    <template v-for="action in split.shown" :key="action.key">
      <DropdownMenuRoot v-if="action.children">
        <DropdownMenuTrigger class="btn-icon" :aria-label="action.label" :title="action.label">
          <component :is="action.icon" class="size-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="start" :side-offset="8" :collision-padding="16" :class="MENU">
            <ActionMenuItem v-for="child in action.children" :key="child.key" :action="child" />
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
      <component
        :is="action.href ? 'a' : 'button'"
        v-else
        :type="action.href ? undefined : 'button'"
        :href="action.href"
        :class="['btn-icon', action.danger && '!text-danger']"
        :aria-label="action.label"
        :title="action.label"
        @click="action.onSelect?.()"
      >
        <component :is="action.icon" class="size-4" aria-hidden="true" />
      </component>
    </template>
    <ActionMenu v-if="split.folded.length > 0" :actions="split.folded" small />
  </div>
</template>

<script setup lang="ts">
import { DropdownMenuContent, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { type BarAction, MENU, splitByRoom } from "../vue/action-bar";
import ActionMenu from "./ActionMenu.vue";
import ActionMenuItem from "./ActionMenuItem.vue";

const props = defineProps<{ actions: BarAction[] }>();

// Measured, not a breakpoint: the room depends on how long "Open" is in the learner's language.
const row = useTemplateRef<HTMLElement>("row");
const room = ref(Number.POSITIVE_INFINITY);
const split = computed(() => splitByRoom(props.actions, room.value));

const observer = new ResizeObserver(measure);
function measure(): void {
  if (row.value) room.value = row.value.clientWidth;
}
onMounted(() => {
  measure();
  if (row.value) observer.observe(row.value);
});
onBeforeUnmount(() => observer.disconnect());
</script>
