<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { useFormat } from '~/composables/useFormat'
import type { EndCheck } from '~/../server/lib/contracts/admin'

// Draft: while the event is live the admin's overview answers "what is going
// on right now?". Each number is something that may need a hand.
const props = defineProps<{ eventId: string }>()
const { euro } = useFormat()
const check = ref<EndCheck | null>(null)
const waiting = ref(0)
const takenCents = ref<number | null>(null)

async function load() {
  const api = useApi()
  const id = props.eventId
  const [c, j, r] = await Promise.allSettled([
    api.get<EndCheck>(`/api/admin/events/${id}/end-check`),
    api.get<{ pending: unknown[] }>(`/api/admin/events/${id}/join`),
    api.get<{ rows: { totalCents: number }[] }>(`/api/admin/events/${id}/reports?type=payments_by_staff`),
  ])
  if (c.status === 'fulfilled') check.value = c.value
  if (j.status === 'fulfilled') waiting.value = j.value.pending.length
  if (r.status === 'fulfilled') takenCents.value = r.value.rows.reduce((s, x) => s + x.totalCents, 0)
}
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  void load()
  timer = setInterval(load, 15000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const tiles = computed(() => [
  { key: 'taken', value: takenCents.value === null ? '–' : euro(takenCents.value), to: 'reports', alert: false },
  { key: 'openTables', value: check.value ? `${check.value.openTables.count} · ${euro(check.value.openTables.totalCents)}` : '–', to: '/staff', alert: false },
  { key: 'undelivered', value: String(check.value?.undeliveredItems ?? '–'), to: '/staff', alert: (check.value?.undeliveredItems ?? 0) > 0 },
  { key: 'waiting', value: String(waiting.value), to: 'staff', alert: waiting.value > 0 },
])
</script>

<template>
  <section class="rounded border-2 border-emerald-300 bg-surface p-4" data-test="live-now">
    <h2 class="text-sm font-semibold text-slate-700">
      {{ $t('admin.liveNow.title') }}
    </h2>
    <ul class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
      <li v-for="tile in tiles" :key="tile.key">
        <NuxtLink
          :to="tile.to.startsWith('/') ? tile.to : `/admin/events/${eventId}/${tile.to}`"
          class="block rounded-lg border p-3"
          :class="tile.alert ? 'border-amber-400 bg-amber-50' : 'border-slate-200'"
        >
          <span class="block text-xs text-slate-500">{{ $t(`admin.liveNow.${tile.key}`) }}</span>
          <span class="mt-1 block text-2xl font-bold text-slate-900">{{ tile.value }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
