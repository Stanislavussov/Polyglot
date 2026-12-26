<template>
  <!-- How much friends have sent, on the corner of an icon. Seen only: the control it sits on says it in its own name. -->
  <span
    class="pointer-events-none absolute left-1/2 grid w-max h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-xs font-bold tabular-nums text-primary-fg whitespace-nowrap"
    aria-hidden="true"
  >
    {{ newsLabel(friendNews) }}
  </span>
</template>

<script setup lang="ts">
import { friendNews, newsLabel } from "../vue/friend-news";
</script>
