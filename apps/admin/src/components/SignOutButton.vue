<template>
  <div>
    <button
      type="button"
      class="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:min-h-9"
      @click="signOut"
    >
      <LogOut class="size-4 shrink-0 text-gray-500" aria-hidden="true" />
      Sign out
    </button>
    <p v-if="failed" role="alert" class="px-3 pt-1 text-xs text-red-700">Sign-out did not finish. Try again.</p>
  </div>
</template>

<script setup lang="ts">
import { LogOut } from "lucide-vue-next";
import { ref } from "vue";
import { auth } from "../lib/api";

const failed = ref(false);

async function signOut(): Promise<void> {
  failed.value = false;
  try {
    await auth.logout();
  } catch {
    failed.value = true;
  }
}
</script>
