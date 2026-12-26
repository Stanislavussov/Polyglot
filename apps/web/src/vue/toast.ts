import { computed } from "vue";
import { client } from "./client";

export const toastMessage = computed(() => client.toasts.get().message);
export const toastFailed = computed(() => client.toasts.get().failed);
export const toast = client.toasts.done;
export const toastFailure = client.toasts.failure;
