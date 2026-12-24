<template>
  <!-- AppSelect for several choices at once: the same field, and a tick beside every option. -->
  <PopoverRoot>
    <PopoverTrigger :aria-label="`${label}: ${summary}`" class="field flex items-center justify-between gap-3 text-left">
      <span :class="['min-w-0 truncate', { 'text-ink-muted': modelValue.length === 0 }]">{{ summary }}</span>
      <ChevronDown class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        align="start"
        :side-offset="6"
        :collision-padding="16"
        class="menu z-50 max-h-[min(36rem,var(--reka-popover-content-available-height))] w-[var(--reka-popover-trigger-width)] min-w-64 overflow-y-auto p-2"
      >
        <MenuCheck :checked="all" :some="!all && modelValue.length > 0" @change="pickAll"><span class="font-medium">{{ allLabel }}</span></MenuCheck>
        <!-- Two columns where there is room: a long list would not fit a computer or a phone on its side. -->
        <div class="grid sm:grid-cols-2">
          <MenuCheck v-for="option in options" :key="option.value" :checked="modelValue.includes(option.value)" @change="pick(option.value, $event)">
            {{ option.label }}
            <span v-if="option.example" :lang="option.exampleLang" class="text-sm text-ink-muted">{{ option.example }}</span>
          </MenuCheck>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts" generic="T extends string">
import { ChevronDown } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { computed } from "vue";
import MenuCheck from "./MenuCheck.vue";

interface CheckOption<V> {
  value: V;
  label: string;
  example?: string;
  exampleLang?: string;
}

const props = defineProps<{
  modelValue: readonly T[];
  options: readonly CheckOption<T>[];
  /** The field's name for a screen reader. Not an id to point at: the trigger of Reka's popover replaces its own id. */
  label: string;
  allLabel: string;
  /** Said in the field while nothing is ticked. */
  noneLabel: string;
}>();
const emit = defineEmits<{ "update:modelValue": [value: T[]] }>();

const all = computed(() => props.modelValue.length === props.options.length);
const summary = computed(() => {
  if (all.value) return props.allLabel;
  const picked = props.options.filter(({ value }) => props.modelValue.includes(value));
  return picked.map(({ label }) => label).join(", ") || props.noneLabel;
});

const pickAll = (on: boolean): void => emit("update:modelValue", on ? props.options.map(({ value }) => value) : []);
function pick(changed: T, on: boolean): void {
  const picked = props.options.map(({ value }) => value);
  emit("update:modelValue", picked.filter((value) => (value === changed ? on : props.modelValue.includes(value))));
}
</script>
