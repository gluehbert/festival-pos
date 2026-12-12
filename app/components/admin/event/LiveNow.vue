<script setup lang="ts">
import { computed } from 'vue'
import { useApi } from '~/composables/useApi'
import { usePolling } from '~/composables/usePolling'
import { useFormat } from '~/composables/useFormat'
import type { LiveNow } from '~/../server/lib/contracts/admin'

// While the event is live the overview answers "what is going on right now?".
// Each tile leads to where it can be dealt with; helpers waiting at the join
// link are the one thing that needs the admin's hand, so that tile lights up.
const props = defineProps<{ eventId: string }>()
const { euro } = useFormat()
const api = useApi()

const polling = usePolling(() => api.get<LiveNow>(`/api/admin/events/${props.eventId}/live`), { intervalMs: 15_000, maxBackoffMs: 60_000 })

const tiles = computed(() => {
  const d = polling.data.value
  const tab = (t: string) => `/admin/events/${props.eventId}/${t}`
  return [
    { key: 'taken', value: d ? euro(d.takenCents) : '–', to: tab('reports'), alert: false },
    { key: 'openTables', value: d ? `${d.openTables.count} · ${euro(d.openTables.totalCents)}` : '–', to: '/staff', alert: false },
    { key: 'undelivered', value: d ? String(d.undeliveredItems) : '–', to: '/staff', alert: false },
    { key: 'waiting', value: d ? String(d.waitingHelpers) : '–', to: tab('staff'), alert: (d?.waitingHelpers ?? 0) > 0 },
  ]
})
</script>

<template>
  <section class="rounded border-2 border-emerald-300 bg-surface p-4" data-test="live-now">
    <h2 class="text-sm font-semibold text-slate-700">
      {{ $t('admin.liveNow.title') }}
    </h2>
    <ul class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
      <li v-for="tile in tiles" :key="tile.key">
        <NuxtLink
          :to="tile.to"
          class="block min-h-[44px] rounded-lg border p-3"
          :class="tile.alert ? 'border-amber-400 bg-amber-50' : 'border-slate-200'"
          :data-test="`live-${tile.key}`"
        >
          <span class="block text-xs text-slate-600">{{ $t(`admin.liveNow.${tile.key}`) }}</span>
          <span class="mt-1 block text-2xl font-bold text-slate-900">{{ tile.value }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
