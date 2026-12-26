<template>
  <div>
    <h2 ref="title" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.login.passkey") }}</h2>
    <p class="mt-3 text-balance text-base">{{ t("web.passkey.hint") }}</p>
    <div class="mt-6 flex flex-col gap-3">
      <button type="button" class="btn-primary w-full" :disabled="busy" @click="emit('signIn')">
        {{ t("web.passkey.signIn") }}
      </button>
      <button type="button" class="btn-secondary w-full" :disabled="busy" @click="emit('signUp')">
        {{ t("web.passkey.create") }}
      </button>
    </div>
    <p class="mt-4 text-balance text-sm text-ink-muted">{{ t("web.passkey.already") }}</p>
    <button type="button" class="filter-reset mt-2" :disabled="busy" @click="emit('cancel')">{{ t("web.login.cancel") }}</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { t } from "../vue/i18n";

// Two buttons, not one: a browser does not tell "no passkey here" from "closed the window", so the page
// cannot decide by itself to create an account.
defineProps<{ busy?: boolean }>();
const emit = defineEmits<{ signIn: []; signUp: []; cancel: [] }>();

// The panel takes the place of the button that was pressed, so focus moves to it.
const title = ref<HTMLElement | null>(null);
onMounted(() => title.value?.focus());
</script>
