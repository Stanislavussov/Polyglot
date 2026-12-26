<template>
  <section>
    <BackLink href="/settings/" :label="t('web.nav.settings')" />
    <h1 class="page-title">{{ t("web.extension.title") }}</h1>

    <!-- The extension's settings button leads here; before the store has it, only those who already have it come. -->
    <template v-if="!challenge">
      <LookupSectionsEditor />
      <ExtensionHistory />
      <InstallExtensionCard v-if="EXTENSION_STORE_URL" :store-url="EXTENSION_STORE_URL" />
    </template>
    <div v-else class="card mt-6 space-y-4">
      <MonsterPlug :connected="state === 'done'" />
      <div v-if="state === 'done'" ref="done" tabindex="-1" class="outline-none">
        <h2 class="flex items-center gap-2 text-xl font-semibold">
          <CircleCheck class="size-6 shrink-0" aria-hidden="true" />{{ t("web.extension.doneTitle") }}
        </h2>
        <p class="mt-1 text-base">{{ t("web.extension.doneText") }}</p>
      </div>
      <template v-else>
        <p class="text-base">{{ t("web.extension.connectText") }}</p>
        <p v-if="state === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {{ t("web.extension.failed") }}
        </p>
        <button type="button" class="btn-primary" :disabled="state === 'busy'" @click="connect">
          {{ t(state === "busy" ? "web.extension.connecting" : "web.extension.connectButton") }}
        </button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CircleCheck } from "lucide-vue-next";
import { nextTick, ref } from "vue";
import { api } from "../platform/api";
import { handCodeToExtension } from "../lib/extension-connect";
import { EXTENSION_STORE_URL } from "../lib/extension-store";
import { t } from "../vue/i18n";
import BackLink from "./BackLink.vue";
import ExtensionHistory from "./ExtensionHistory.vue";
import InstallExtensionCard from "./InstallExtensionCard.vue";
import LookupSectionsEditor from "./LookupSectionsEditor.vue";
import MonsterPlug from "./MonsterPlug.vue";

// Only the extension opens this page with a challenge; without one there is nothing to connect.
const challenge = new URLSearchParams(window.location.search).get("challenge") ?? "";
const state = ref<"idle" | "busy" | "done" | "failed">("idle");
const done = ref<HTMLElement | null>(null);

async function connect(): Promise<void> {
  state.value = "busy";
  try {
    const { code } = await api.extensionCode(challenge);
    state.value = (await handCodeToExtension(code)) ? "done" : "failed";
  } catch {
    state.value = "failed";
  }
  if (state.value === "done") {
    await nextTick();
    done.value?.focus();
  }
}
</script>
