<template>
  <!-- The one "back" link above a sub-page's title; -my-2 keeps its 44px tap height from widening the gap to the title. -->
  <a :href="from?.href ?? href" class="-my-2 flex min-h-11 w-fit items-center gap-1 text-sm text-ink-muted hover:underline" @click="back">
    <ChevronLeft class="size-4" aria-hidden="true" />{{ from?.label ?? label }}
  </a>
</template>

<script setup lang="ts">
import { ChevronLeft } from "lucide-vue-next";
import { cameFrom, goBack } from "../lib/came-from";
import { t } from "../lib/i18n";
import { isPlainClick } from "../lib/navigation";
import { pageAt } from "../lib/pages";
import { pageTitle } from "../lib/path-choice";
import type { PageName } from "../lib/types";

const props = defineProps<{
  /** The section above, for a page opened directly. */
  href: string;
  label: string;
  /** Between two screens of one page: the page itself decides where this leads. */
  inside?: boolean;
}>();

function origin(): { href: string; label: string | null } | null {
  const place = props.inside ? null : cameFrom();
  const path = place?.href.split("?")[0];
  const page = path && pageAt(path);
  if (!place || !page) return null;
  // The page knows its own section better: a friend by name, not just "Friends". That name may come later.
  const isSection = path === props.href.split("?")[0];
  return { href: place.href, label: isSection ? null : t(BACK_LABEL[page] ?? pageTitle(page)) };
}

// Both pages about friends are titled "Friends" until the friend is known.
const BACK_LABEL: Partial<Record<PageName, string>> = { words: "web.friends.allWords" };

const from = origin();

function back(event: MouseEvent): void {
  if (!from || !isPlainClick(event)) return;
  event.preventDefault();
  goBack();
}
</script>
