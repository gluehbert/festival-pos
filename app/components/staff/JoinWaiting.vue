<script setup lang="ts">
import { ref, watch } from 'vue'
import { useApi } from '~/composables/useApi'
import { usePolling } from '~/composables/usePolling'
import { useAttention } from '~/composables/useAttention'
import { createSeenTracker } from '~/utils/arrivals'
import type { JoinWaiting } from '~/../server/lib/contracts/join'

// Helpers waiting at the join link show up where the shift lead already
// looks: one tap on a role lets them in. Making someone shift lead, and the
// list of everyone who joined, stay on the admin's event page.
type Role = 'waiter' | 'kitchen' | 'bar' | 'cafe'
const ROLES: Role[] = ['waiter', 'kitchen', 'bar', 'cafe']

const api = useApi()
const pending = ref<JoinWaiting['pending']>([])
const busy = ref<string[]>([])
const failed = ref<string | null>(null)

const polling = usePolling(async () => {
  pending.value = (await api.get<JoinWaiting>('/api/tickets/join-requests')).pending
  return pending.value
}, { intervalMs: 8000, maxBackoffMs: 30_000 })

// Someone new waiting: tone + vibration, like a guest's call.
const attention = useAttention()
const seen = createSeenTracker()
watch(pending, (list) => {
  if (seen.update(list.map((p) => p.id)).length > 0) attention.notify()
})

async function decide(id: string, decision: 'approve' | 'reject', role: Role = 'waiter') {
  busy.value = [...busy.value, id]
  failed.value = null
  try {
    await api.post(`/api/tickets/join-requests/${id}`, { decision, role })
    pending.value = pending.value.filter((p) => p.id !== id)
  }
  catch {
    // Someone else decided meanwhile, or this account is the admin's to let in.
    failed.value = id
    polling.refresh()
  }
  finally {
    busy.value = busy.value.filter((b) => b !== id)
  }
}
</script>

<template>
  <section v-if="pending.length > 0" class="mt-4 rounded-lg border-2 border-primary bg-surface p-3" data-test="join-waiting">
    <h2 class="flex items-center gap-2 font-semibold text-slate-900">
      <UIcon name="i-lucide-user-plus" class="size-5 shrink-0" aria-hidden="true" />
      {{ $t('staff.joinWaiting.title', { n: pending.length }, pending.length) }}
    </h2>
    <ul class="mt-2 divide-y divide-slate-100">
      <li v-for="p in pending" :key="p.id" class="py-2" data-test="join-waiting-person">
        <div class="flex items-center justify-between gap-2">
          <span class="min-w-0 truncate font-semibold text-slate-900">{{ p.name }}</span>
          <button
            type="button"
            class="min-h-[44px] shrink-0 px-2 text-sm text-slate-600 underline disabled:opacity-50"
            :disabled="busy.includes(p.id)"
            data-test="join-waiting-reject"
            @click="decide(p.id, 'reject')"
          >
            {{ $t('admin.join.reject') }}
          </button>
        </div>
        <p v-if="p.rejoin" class="text-xs text-amber-700">
          {{ $t('admin.join.rejoin') }}
        </p>
        <p class="text-xs text-slate-600">
          {{ $t('staff.joinWaiting.letInAs') }}
        </p>
        <div class="mt-1 grid grid-cols-2 gap-1 sm:grid-cols-4">
          <button
            v-for="r in ROLES"
            :key="r"
            type="button"
            class="min-h-[44px] rounded-lg border-2 border-slate-300 bg-surface px-1 text-sm font-semibold text-slate-900 disabled:opacity-50"
            :disabled="busy.includes(p.id)"
            :data-test="`join-as-${r}`"
            @click="decide(p.id, 'approve', r)"
          >
            {{ $t(`admin.staff.roles.${r}`) }}
          </button>
        </div>
        <p v-if="failed === p.id" class="mt-1 text-sm text-rose-700" role="alert" data-test="join-waiting-failed">
          {{ $t('staff.joinWaiting.failed') }}
        </p>
      </li>
    </ul>
  </section>
</template>
