<template>
  <!-- The lock is behind: only the joy of it and the way on. The words it was opened with say nothing any more. -->
  <div class="opened grid justify-items-center gap-5 text-center">
    <LockBody class="lock" open :shut="false" :label="t('web.lock.title')">
      <!-- The card's own surface shows through: a monster of any colour is seen on it, and not on steel. -->
      <div class="p-3">
        <div class="grid place-items-center rounded-2xl bg-surface pt-6 pb-3">
          <MonsterFigure class="monster h-28" :monster="ownMonster" face="happy" />
        </div>
      </div>
    </LockBody>
    <div class="w-full space-y-5">
      <h2 :id="titleId" class="break-words text-3xl font-semibold">{{ t("web.lock.opened") }}</h2>
      <!-- Focus lands here, so the button also says what has just happened. -->
      <button ref="button" type="button" class="btn-primary w-full sm:w-auto" :aria-describedby="titleId" @click="emit('next')">
        {{ t(last ? "web.welcome.finish" : "web.lock.next") }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from "vue";
import { t } from "../lib/i18n";
import { ownMonster } from "../lib/own-monster";
import LockBody from "./LockBody.vue";
import MonsterFigure from "./MonsterFigure.vue";

defineProps<{ last: boolean }>();
const emit = defineEmits<{ next: [] }>();
const titleId = useId();

const button = useTemplateRef<HTMLElement>("button");
onMounted(() => button.value?.focus({ preventScroll: true }));
</script>

<style scoped>
.lock {
  max-width: 14rem;
}
.lock :deep(.shackle) {
  animation: spring 0.5s cubic-bezier(0.3, 1.4, 0.5, 1) backwards;
}
.monster {
  transform-origin: 50% 100%;
  animation: hop 0.6s 0.25s ease-in-out 3;
}
/* A phone on its side: the way on stands beside the lock, since under it there is no screen left. */
@media (max-height: 480px) {
  .opened {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: center;
  }
  .lock {
    max-width: 10rem;
  }
  .monster {
    height: 4.5rem;
  }
}
@keyframes spring {
  from {
    transform: translateY(0.5rem);
  }
}
@keyframes hop {
  0%,
  100% {
    transform: scale(1.05, 0.94);
  }
  45% {
    transform: translateY(-0.9rem) scale(0.97, 1.04);
  }
}
</style>
