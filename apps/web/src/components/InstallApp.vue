<template>
  <section v-if="method !== 'none'" class="card mt-6 space-y-4" aria-labelledby="install-title">
    <div class="flex items-start gap-3">
      <img src="/icon-192.png" alt="" class="size-12 shrink-0 rounded-xl" />
      <div class="min-w-0">
        <h2 id="install-title" class="text-xl font-semibold">{{ t("web.pwa.installTitle") }}</h2>
        <p class="mt-1 text-sm text-ink-muted">{{ t("web.pwa.installText") }}</p>
      </div>
    </div>
    <button v-if="method === 'prompt'" type="button" class="btn-primary" @click="install">
      <Download class="size-5" aria-hidden="true" />{{ t("web.pwa.installButton") }}
    </button>
    <p v-else class="flex items-center gap-2 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
      <Share class="size-5 shrink-0" aria-hidden="true" />{{ t("web.pwa.installIos") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { Download, Share } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { currentInstallMethod, promptInstall } from "../lib/pwa-runtime";
import { toast } from "../lib/toast";

const method = computed(currentInstallMethod);

async function install(): Promise<void> {
  if (await promptInstall()) toast(t("web.pwa.installed"));
}
</script>
