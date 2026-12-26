<template>
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.run.shop.title") }}</template>
    <div class="space-y-5">
      <p class="flex items-center gap-2 text-2xl font-semibold tabular-nums" role="status" :aria-label="t('web.run.coins', { count: wallet.coins })">
        <Coins class="size-6" aria-hidden="true" />{{ wallet.coins }}
      </p>
      <ul class="space-y-5">
        <li v-for="{ item, icon, price, owned } in rows" :key="item" class="flex items-center gap-3">
          <component :is="icon" class="size-6 shrink-0" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="break-words text-base font-semibold">{{ t(`web.run.shop.${item}`) }}</p>
            <p class="text-sm text-ink-muted">{{ t(`web.run.shop.${item}.text`) }}</p>
            <p v-if="owned > 0" class="text-sm font-medium">{{ t("web.run.shop.have", { count: owned }) }}</p>
          </div>
          <p v-if="price === null" class="shrink-0 text-sm text-ink-muted">{{ t("web.run.shop.full") }}</p>
          <button
            v-else
            type="button"
            class="btn-secondary shrink-0 tabular-nums"
            :aria-disabled="price > wallet.coins"
            :class="{ 'opacity-60': price > wallet.coins }"
            :aria-label="t('web.run.shop.buy', { item: t(`web.run.shop.${item}`), price })"
            @click="emit('buy', item)"
          >
            <Coins class="size-4" aria-hidden="true" />{{ price }}
          </button>
        </li>
      </ul>
      <p class="text-base text-ink-muted">{{ t("web.run.shop.how") }}</p>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Coins, HeartPlus, Lightbulb, Shield, Sparkles } from "lucide-vue-next";
import { type Component, computed } from "vue";
import { t } from "../vue/i18n";
import { goodsFor, priceOf, type ShopItem, type Wallet } from "../lib/phrase-run/shop";
import BottomSheet from "./BottomSheet.vue";

const props = defineProps<{ open: boolean; wallet: Wallet; threeLives: boolean }>();
const emit = defineEmits<{ buy: [item: ShopItem]; close: [] }>();

const ICONS: Readonly<Record<ShopItem, Component>> = { hint: Lightbulb, shield: Shield, life: HeartPlus, trail: Sparkles };
const rows = computed(() =>
  goodsFor(props.threeLives).map((item) => ({
    item,
    icon: ICONS[item],
    price: priceOf(props.wallet, item),
    owned: item === "trail" ? props.wallet.trail : props.wallet.bag[item],
  })),
);
</script>
