<template>
  <AppModal :open="open" :title="title" @close="$emit('cancel')">
    <p class="text-sm text-gray-600">{{ message }}</p>
    <div class="mt-6 grid grid-cols-2 gap-3 sm:flex sm:justify-end">
      <AppButton variant="secondary" @click="$emit('cancel')">Cancel</AppButton>
      <AppButton variant="danger" @click="$emit('confirm')">{{ confirmLabel }}</AppButton>
    </div>
  </AppModal>
</template>

<script setup lang="ts">
import AppButton from "./ui/AppButton.vue";
import AppModal from "./ui/AppModal.vue";

defineProps<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
}>();

defineEmits<{
  confirm: [];
  cancel: [];
}>();
</script>
