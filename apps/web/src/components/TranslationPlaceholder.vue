<template>
  <!-- One translation's shape in the group — language row, word type, then the word — held until the first word lands.
       A few bars only: a crowd of small shapes read as noise, and their height never matched what arrived. The type
       line is kept because nearly every word arrives with one (noun, verb), and without it the group grew on landing. -->
  <div class="rounded-xl bg-surface-muted p-4" aria-hidden="true">
    <div class="flex h-9 items-center"><div class="skeleton-on-muted h-4 w-24 rounded" /></div>
    <div class="mt-1 flex h-[1.375rem] items-center"><div class="skeleton-on-muted h-3 w-12 rounded" /></div>
    <div class="skeleton-on-muted h-7 w-1/2 max-w-48 rounded-lg" />
  </div>
</template>
