<template>
  <section v-if="kind !== 'none'" class="card mt-6 space-y-4" aria-labelledby="install-title">
    <div class="flex items-start gap-3">
      <img src="/icon-192.png" alt="" class="size-12 shrink-0 rounded-xl" />
      <div class="min-w-0">
        <h2 id="install-title" class="text-xl font-semibold">{{ t("web.pwa.installTitle") }}</h2>
        <p class="mt-1 text-sm text-ink-muted">{{ t("web.pwa.installText") }}</p>
      </div>
    </div>
    <button v-if="kind === 'prompt'" type="button" class="btn-primary" @click="install">
      <Download class="size-5" aria-hidden="true" />{{ t("web.pwa.installButton") }}
    </button>
    <button v-else type="button" class="btn-secondary" @click="openInstallGuide(false)">
      <SquarePlus class="size-5" aria-hidden="true" />{{ t("web.install.howTo") }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { Download, SquarePlus } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { currentGuideKind, openInstallGuide, promptInstall } from "../lib/pwa-runtime";
import { toast } from "../lib/toast";

const kind = computed(currentGuideKind);

async function install(): Promise<void> {
  if (await promptInstall()) toast(t("web.pwa.installed"));
}
</script>
