<script setup lang="ts">
import { computed } from 'vue'
import type { DeviceMode } from '~/composables/useDeviceMode'

// The order buttons of the service screen. The device's main job gets the
// big button: table orders on a waiter's phone, walk-ins at the counter.
// Pfand and helper meals only show when the event uses them.
const props = defineProps<{ mode: DeviceMode; deposit: boolean; staffMeals: boolean }>()

const table = { to: '/staff/order', key: 'staff.overview.newOrder', icon: 'i-lucide-plus', test: 'new-order-link' }
const counter = { to: '/staff/order?walkin=1', key: 'staff.overview.walkin', icon: 'i-lucide-shopping-bag', test: 'walkin-link' }
const second = computed(() => (props.mode === 'counter' ? table : counter))
const slim = computed(() => [
  second.value,
  ...(props.deposit ? [{ to: '/staff/deposit', key: 'staff.deposit.nav', test: 'deposit-link' }] : []),
  ...(props.staffMeals ? [{ to: '/staff/order?meal=1', key: 'staff.meal.nav', test: 'staff-meal-link' }] : []),
])
</script>

<template>
  <!-- Draft: a waiter's phone starts at the tables; a free tile is the new order.
       The rarer jobs share one slim row. The counter keeps its big walk-in button. -->
  <div class="mt-4 grid gap-2" :class="['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3'][slim.length]" data-test="service-actions">
    <NuxtLink
      v-if="mode === 'counter'"
      :to="counter.to"
      :class="['', 'col-span-1', 'col-span-2', 'col-span-3'][slim.length]" class="flex min-h-[56px] items-center justify-center gap-2 rounded-lg bg-brand-gradient px-3 text-center text-lg font-semibold text-brand-contrast"
      :data-test="counter.test"
    >
      <UIcon :name="counter.icon" class="size-5 shrink-0" aria-hidden="true" />
      {{ $t(counter.key) }}
    </NuxtLink>
    <NuxtLink
      v-for="a in slim"
      :key="a.test"
      :to="a.to"
      class="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-surface px-2 text-center text-sm font-semibold leading-tight text-slate-800"
      :data-test="a.test"
    >
      {{ $t(a.key) }}
    </NuxtLink>
  </div>
</template>
