<template>
  <!-- A whole monster standing still, hair and ears included: an avatar, a choice, the one being built. -->
  <svg :viewBox="close ? '11 15 42 38' : '4 -4 56 60'" :class="['text-primary', !close && 'overflow-visible']" fill="currentColor" aria-hidden="true">
    <MonsterBody :monster="monster" :face="face" />
  </svg>
</template>

<script setup lang="ts">
import type { Monster } from "@polyglot/core/learner-profile";
import type { MonsterFace } from "../lib/monster-art";
import MonsterBody from "./MonsterBody.vue";

// `close` frames the face alone, for details too small to compare on a whole monster.
withDefaults(defineProps<{ monster?: Monster | null; face?: MonsterFace; close?: boolean }>(), { monster: null, face: "calm" });
</script>
