<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useApi } from '~/composables/useApi'

// Draft: helpers waiting at the join link show up where the shift lead
// already looks. One tap per role lets them in; the admin page keeps the rest.
type Role = 'waiter' | 'kitchen' | 'bar' | 'cafe'
interface Pending { id: string; name: string; role: string | null }
const ROLES: Role[] = ['waiter', 'kitchen', 'bar', 'cafe']
const pending = ref<Pending[]>([])
const busy = ref(false)

async function load() {
  try {
    pending.value = (await useApi().get<{ pending: Pending[] }>('/api/tickets/join-requests')).pending
  }
  catch { /* next poll */ }
}
async function decide(id: string, decision: 'approve' | 'reject', role: Role = 'waiter') {
  busy.value = true
  try {
    await useApi().post(`/api/tickets/join-requests/${id}`, { decision, role })
    await load()
  }
  finally {
    busy.value = false
  }
}
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  void load()
  timer = setInterval(load, 8000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <section v-if="pending.length > 0" class="mt-4 rounded-lg border-2 border-primary bg-surface p-3" data-test="join-waiting">
    <h2 class="flex items-center gap-2 font-semibold text-slate-900">
      <UIcon name="i-lucide-user-plus" class="size-5 shrink-0" aria-hidden="true" />
      {{ $t('staff.joinWaiting.title', { n: pending.length }, pending.length) }}
    </h2>
    <ul class="mt-2 divide-y divide-slate-100">
      <li v-for="p in pending" :key="p.id" class="py-2">
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-slate-900">{{ p.name }}</span>
          <button type="button" class="min-h-[44px] px-2 text-sm text-slate-500 underline" :disabled="busy" @click="decide(p.id, 'reject')">
            {{ $t('admin.join.reject') }}
          </button>
        </div>
        <p class="text-xs text-slate-500">
          {{ $t('staff.joinWaiting.letInAs') }}
        </p>
        <div class="mt-1 grid grid-cols-4 gap-1">
          <button
            v-for="r in ROLES"
            :key="r"
            type="button"
            class="min-h-[44px] rounded-lg border-2 border-slate-300 bg-surface px-1 text-sm font-semibold text-slate-900 disabled:opacity-50"
            :disabled="busy"
            :data-test="`join-as-${r}`"
            @click="decide(p.id, 'approve', r)"
          >
            {{ $t(`admin.staff.roles.${r}`) }}
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
