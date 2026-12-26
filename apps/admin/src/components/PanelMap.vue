<template>
  <section class="mt-10">
    <h2 class="text-lg font-semibold text-gray-900">Where everything is</h2>
    <div class="mt-4 grid gap-x-10 gap-y-8 lg:grid-cols-2">
      <section v-for="section in SECTIONS" :key="section.name">
        <h3 class="text-sm font-semibold text-gray-900">{{ section.name }}</h3>
        <p class="text-sm text-gray-600">{{ section.about }}</p>
        <ul class="mt-2 divide-y divide-gray-200 border-y border-gray-200">
          <li v-for="page in section.pages" :key="page.href">
            <a
              :href="page.href"
              class="flex gap-3 px-1 py-2.5 transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
            >
              <component :is="page.icon" class="mt-0.5 size-4 shrink-0 text-gray-500" aria-hidden="true" />
              <span class="min-w-0">
                <span class="block text-sm font-medium text-indigo-700">{{ page.name }}</span>
                <span class="block text-sm text-gray-600">{{ page.about }}</span>
              </span>
            </a>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { SECTIONS } from "../lib/navigation";
</script>
