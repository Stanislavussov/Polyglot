<template>
  <!-- One compact menu instead of a select and three buttons: it holds the switch and the rarer list chores,
       so the phone keeps a full-width search under it. -->
  <div class="min-w-0">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        id="dictionary-switch"
        class="btn-secondary min-h-12 max-w-full justify-start gap-2 sm:max-w-xs"
        :aria-label="`${t('web.dictionaries.label')}: ${current?.name ?? ''}`"
      >
        <span v-if="current?.icon" aria-hidden="true">{{ current.icon }}</span>
        <span class="min-w-0 truncate">{{ current?.name }}</span>
        <Users v-if="current?.shared" class="size-4 shrink-0" aria-hidden="true" />
        <span v-if="current" class="shrink-0 font-normal text-ink-muted">{{ current.count }}</span>
        <ChevronDown class="size-4 shrink-0" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent align="start" :side-offset="6" :collision-padding="16" :class="MENU">
          <DropdownMenuItem v-for="d in dictionaries" :key="d.id" :class="MENU_ITEM" @select="emit('select', d.id)">
            <Check :class="['size-4 shrink-0', d.id !== current?.id && 'invisible']" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ d.icon ? `${d.icon} ` : "" }}{{ d.name }}</span>
            <Users v-if="d.shared" class="size-4 shrink-0 text-ink-muted" role="img" :aria-label="t('web.shared.together')" />
            <span class="text-ink-muted">{{ d.count }}</span>
          </DropdownMenuItem>
          <!-- What can be done with this dictionary stays here, or its buttons pushed the words off a phone's screen.
               The default one is every word: "Review" in the menu already covers it, and it stays private. -->
          <template v-if="manageable && current && !current.isDefault">
            <DropdownMenuSeparator class="my-1 h-px bg-line" />
            <DropdownMenuItem v-if="current.count > 0" as="a" :href="`/review/?dict=${current.id}`" :class="MENU_ITEM">
              <GraduationCap class="size-4" aria-hidden="true" />{{ t("web.shared.review") }}
            </DropdownMenuItem>
            <DropdownMenuItem v-if="dictionaries.length > 1" :class="MENU_ITEM" @select="emit('addWords')">
              <FolderPlus class="size-4" aria-hidden="true" />{{ t("web.dictionaries.addWords") }}
            </DropdownMenuItem>
            <DropdownMenuItem :class="MENU_ITEM" @select="emit('people')">
              <Users class="size-4" aria-hidden="true" />{{ t("web.shared.together") }}
            </DropdownMenuItem>
          </template>
          <DropdownMenuSeparator class="my-1 h-px bg-line" />
          <DropdownMenuItem :class="MENU_ITEM" @select="form.open('create', current)">
            <Plus class="size-4" aria-hidden="true" />{{ t("web.dictionaries.create") }}
          </DropdownMenuItem>
          <DropdownMenuItem v-if="current" :class="MENU_ITEM" @select="form.open('rename', current)">
            <Pencil class="size-4" aria-hidden="true" />{{ t("web.dictionaries.rename") }}
          </DropdownMenuItem>
          <DropdownMenuItem v-if="current && !current.isDefault" :class="[MENU_ITEM, 'text-danger']" @select="form.open('delete', current)">
            <component :is="current.shared ? LogOut : Trash2" class="size-4" aria-hidden="true" />{{ deleteLabel }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <!-- Create, rename and delete each get a roomy dialog instead of a row that pushes the list down. -->
    <BottomSheet :open="mode !== null" @close="form.close">
      <template #title>{{ mode === "delete" ? deleteLabel : mode === "rename" ? t("web.dictionaries.rename") : t("web.dictionaries.create") }}</template>
      <DictionaryNameForm v-if="mode === 'create' || mode === 'rename'" id="dictionary-name-form" v-model:name="name" v-model:icon="icon" @submit="form.save" />
      <p v-else-if="current" class="text-base">{{ t(current.shared ? "web.shared.leaveConfirm" : "web.dictionaries.deleteConfirm", { name: current.name }) }}</p>
      <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ error }}</p>
      <template #footer>
        <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" @click="form.close">{{ t("web.dictionaries.cancel") }}</button>
          <button v-if="mode === 'delete'" type="button" class="btn-danger" :disabled="busy" @click="form.confirmDelete">{{ deleteLabel }}</button>
          <button v-else type="submit" form="dictionary-name-form" class="btn-primary" :disabled="busy || name.trim() === ''">{{ t("web.dictionaries.save") }}</button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { Check, ChevronDown, FolderPlus, GraduationCap, LogOut, Pencil, Plus, Trash2, Users } from "lucide-vue-next";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "reka-ui";
import { computed } from "vue";
import { createDictionaryForm } from "../client/dictionary-form";
import type { Dictionary } from "../lib/types";
import { MENU, MENU_ITEM } from "../vue/action-bar";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import DictionaryNameForm from "./DictionaryNameForm.vue";

const props = defineProps<{ dictionaries: Dictionary[]; currentId: number | null; manageable: boolean }>();
const emit = defineEmits<{ select: [id: number]; changed: [selectId: number | null]; addWords: []; people: [] }>();

const current = computed(() => props.dictionaries.find((d) => d.id === props.currentId) ?? props.dictionaries[0] ?? null);
// Deleting one's own part of a shared dictionary is leaving it: the others keep theirs.
const deleteLabel = computed(() => t(current.value?.shared ? "web.shared.leave" : "web.dictionaries.delete"));

const form = useScreen(createDictionaryForm, (selectId: number | null) => emit("changed", selectId));
const { mode, busy, error, ...fields } = fieldsOf(form);
const name = computed({ get: () => fields.name.value, set: form.setName });
const icon = computed({ get: () => fields.icon.value, set: form.setIcon });
</script>
