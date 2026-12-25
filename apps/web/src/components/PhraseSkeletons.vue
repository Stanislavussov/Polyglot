<template>
  <!-- Hold the places of the phrase cards to come. -->
  <div class="space-y-3" aria-hidden="true">
    <div v-for="n in 3" :key="n" class="card space-y-4">
      <div class="flex items-center justify-between">
        <div class="skeleton h-5 w-24 rounded" />
        <div class="skeleton h-9 w-28 rounded-full" />
      </div>
      <div class="skeleton h-8 w-1/2 rounded-lg" />
      <div class="skeleton h-5 w-2/3 rounded" />
      <div class="skeleton h-4 w-11/12 rounded" />
    </div>
  </div>
</template>
