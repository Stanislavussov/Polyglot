<template>
  <!-- The monster itself, as an SVG group in a 64-unit box, for the wait animations to pose and move. -->
  <g class="monster-body">
    <path class="ear ear-left" d="M16 28 L11 7 L32 21 Z" />
    <path class="ear ear-right" d="M48 28 L53 7 L32 21 Z" />
    <path d="M32 14c10.5 0 18.5 7.8 18.5 18.5v5c0 8.3-8.3 14-18.5 14s-18.5-5.7-18.5-14v-5C13.5 21.8 21.5 14 32 14z" />
    <g class="eyes">
      <circle cx="24.5" cy="33.5" r="7" fill="var(--color-monster-eye)" />
      <circle cx="39.5" cy="33.5" r="7" fill="var(--color-monster-eye)" />
      <g class="pupils" fill="var(--color-monster-pupil)">
        <circle cx="24.5" cy="34" r="3.2" />
        <circle cx="39.5" cy="34" r="3.2" />
      </g>
    </g>
  </g>
</template>
