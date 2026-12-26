<template>
  <!-- A native modal: the page behind can be neither clicked, reached by keyboard nor read out. -->
  <dialog
    ref="dialog"
    aria-labelledby="update-required-title"
    class="m-0 h-dvh max-h-none w-full max-w-none bg-canvas p-6 text-ink"
    @cancel.prevent
    @close="show"
  >
    <div class="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center text-center">
      <MonsterMark class="size-20" />
      <h1 id="update-required-title" class="mt-6 text-2xl font-extrabold">{{ t("web.pwa.requiredTitle") }}</h1>
      <p class="mt-3 text-base text-ink-muted">{{ t("web.pwa.requiredText") }}</p>
      <button type="button" class="btn-primary mt-6" :disabled="updating" @click="update">
        <LoaderCircle v-if="updating" class="size-5 animate-spin" aria-hidden="true" />
        {{ t("web.pwa.updateButton") }}
      </button>
      <p v-if="failed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
        {{ t("web.login.unavailable") }}
      </p>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { LoaderCircle } from "lucide-vue-next";
import { onMounted, ref, watch } from "vue";
import { langChosen, setLang, t } from "../vue/i18n";
import { client } from "../vue/client";
import MonsterMark from "./MonsterMark.vue";

const dialog = ref<HTMLDialogElement | null>(null);
const updating = ref(false);
const failed = ref(false);

// Also on close: Chrome closes a dialog on the second Escape whatever `cancel` says.
function show(): void {
  if (!client.release.get().required || dialog.value?.open) return;
  // An old page may never get as far as the learner's settings.
  if (!langChosen()) void setLang(navigator.language.slice(0, 2));
  dialog.value?.showModal();
}

async function update(): Promise<void> {
  updating.value = true;
  failed.value = false;
  try {
    await client.release.update();
  } catch {
    failed.value = true;
    updating.value = false;
  }
}

watch(() => client.release.get().required, show);
onMounted(show);
</script>
