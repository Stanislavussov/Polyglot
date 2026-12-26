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
          <DropdownMenuItem :class="MENU_ITEM" @select="open('create')">
            <Plus class="size-4" aria-hidden="true" />{{ t("web.dictionaries.create") }}
          </DropdownMenuItem>
          <DropdownMenuItem v-if="current" :class="MENU_ITEM" @select="open('rename')">
            <Pencil class="size-4" aria-hidden="true" />{{ t("web.dictionaries.rename") }}
          </DropdownMenuItem>
          <DropdownMenuItem v-if="current && !current.isDefault" :class="[MENU_ITEM, 'text-danger']" @select="open('delete')">
            <component :is="current.shared ? LogOut : Trash2" class="size-4" aria-hidden="true" />{{ deleteLabel }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <!-- Create, rename and delete each get a roomy dialog instead of a row that pushes the list down. -->
    <BottomSheet :open="mode !== null" @close="close">
      <template #title>{{ mode === "delete" ? deleteLabel : mode === "rename" ? t("web.dictionaries.rename") : t("web.dictionaries.create") }}</template>
      <DictionaryNameForm v-if="mode === 'create' || mode === 'rename'" id="dictionary-name-form" v-model:name="name" v-model:icon="icon" @submit="submitName" />
      <p v-else-if="current" class="text-base">{{ t(current.shared ? "web.shared.leaveConfirm" : "web.dictionaries.deleteConfirm", { name: current.name }) }}</p>
      <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ error }}</p>
      <template #footer>
        <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" @click="close">{{ t("web.dictionaries.cancel") }}</button>
          <button v-if="mode === 'delete'" type="button" class="btn-danger" :disabled="busy" @click="confirmDelete">{{ deleteLabel }}</button>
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
import BottomSheet from "./BottomSheet.vue";
import DictionaryNameForm from "./DictionaryNameForm.vue";
import { computed, ref } from "vue";
import { ApiError, api } from "../platform/api";
import { MENU, MENU_ITEM } from "../vue/action-bar";
import { MAX_DICTIONARY_NAME } from "../lib/dictionary-limits";
import { t } from "../vue/i18n";
import type { Dictionary } from "../lib/types";

const props = defineProps<{ dictionaries: Dictionary[]; currentId: number | null; manageable: boolean }>();
const emit = defineEmits<{ select: [id: number]; changed: [selectId: number | null]; addWords: []; people: [] }>();

const current = computed(() => props.dictionaries.find((d) => d.id === props.currentId) ?? props.dictionaries[0] ?? null);
// Deleting one's own part of a shared dictionary is leaving it: the others keep theirs.
const deleteLabel = computed(() => t(current.value?.shared ? "web.shared.leave" : "web.dictionaries.delete"));
const mode = ref<"create" | "rename" | "delete" | null>(null);
const name = ref("");
const busy = ref(false);
const error = ref("");
const icon = ref<string | null>(null);

function open(next: "create" | "rename" | "delete"): void {
  mode.value = next;
  error.value = "";
  name.value = next === "rename" ? (current.value?.name ?? "") : "";
  icon.value = next === "rename" ? (current.value?.icon ?? null) : null;
}

function close(): void {
  mode.value = null;
  error.value = "";
}

async function submitName(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const target = current.value;
    let saved;
    if (mode.value === "rename" && target) {
      saved = name.value.trim() === target.name ? target : await api.renameDictionary(target.id, name.value);
      if (icon.value !== target.icon) saved = await api.setDictionaryIcon(target.id, icon.value);
    } else {
      saved = await api.createDictionary(name.value, icon.value);
    }
    close();
    emit("changed", saved.id);
  } catch (err) {
    error.value =
      err instanceof ApiError && err.code === "invalid_name"
        ? t("web.dictionaries.nameInvalid", { max: MAX_DICTIONARY_NAME })
        : t("web.common.error");
  } finally {
    busy.value = false;
  }
}

async function confirmDelete(): Promise<void> {
  const target = current.value;
  if (!target || busy.value) return;
  busy.value = true;
  try {
    await api.deleteDictionary(target.id);
    close();
    emit("changed", null);
  } catch {
    error.value = t("web.common.error");
  } finally {
    busy.value = false;
  }
}
</script>
