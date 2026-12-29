<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { navigateTo } from '#imports'
import AdminNav from '~/components/admin/AdminNav.vue'
import { useApi } from '~/composables/useApi'
import { useFormat } from '~/composables/useFormat'
import { useAuthStore } from '~/stores/auth'
import type { AppFeedback, AppFeedbackList } from '~/../server/lib/contracts/feedback'

// What helpers sent from "Feedback on the app": open ones first, ticked off
// with one tap once handled.
type Filter = 'open' | 'done' | 'all'
const FILTERS: Filter[] = ['open', 'done', 'all']
const KIND_ICONS = { problem: 'i-lucide-bug', idea: 'i-lucide-lightbulb', praise: 'i-lucide-thumbs-up' } as const

const api = useApi()
const auth = useAuthStore()
const { dateTime } = useFormat()
const items = ref<AppFeedback[]>([])
const loading = ref(true)
const failed = ref(false)
const filter = ref<Filter>('open')
const busyId = ref<string | null>(null)

const shown = computed(() => items.value.filter((f) => filter.value === 'all' || (filter.value === 'done') === (f.doneAt !== null)))
const openCount = computed(() => items.value.filter((f) => f.doneAt === null).length)

async function load() {
  try {
    items.value = (await api.get<AppFeedbackList>('/api/admin/feedback')).items
    failed.value = false
  }
  catch {
    failed.value = true
  }
  finally {
    loading.value = false
  }
}

onMounted(async () => {
  if (!auth.isAuthenticated && !(await auth.refresh())) {
    await navigateTo('/staff/login')
    return
  }
  if (auth.staff?.role !== 'admin') {
    await navigateTo('/staff')
    return
  }
  await load()
})

async function setDone(item: AppFeedback, done: boolean) {
  busyId.value = item.id
  try {
    await api.post(`/api/admin/feedback/${item.id}/done`, { done })
    item.doneAt = done ? new Date().toISOString() : null
  }
  catch {
    failed.value = true
  }
  finally {
    busyId.value = null
  }
}
</script>

<template>
  <main class="mx-auto max-w-5xl px-4 py-6">
    <header class="mb-4">
      <p class="text-xs uppercase tracking-wide text-slate-500">
        {{ $t('admin.kicker') }}
      </p>
      <h1 class="text-2xl font-bold text-slate-900">
        {{ $t('admin.feedback.title') }}
      </h1>
    </header>

    <AdminNav />

    <p class="mb-3 text-sm text-slate-600">
      {{ $t('admin.feedback.intro') }}
    </p>

    <div role="radiogroup" :aria-label="$t('admin.feedback.filter')" class="mb-3 inline-flex rounded border border-slate-200 text-sm" data-test="feedback-filter">
      <button
        v-for="f in FILTERS"
        :key="f"
        type="button"
        role="radio"
        :aria-checked="filter === f"
        :data-filter="f"
        class="min-h-[44px] rounded px-3"
        :class="filter === f ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100'"
        @click="filter = f"
      >
        {{ f === 'open' ? $t('admin.feedback.filters.open', { n: openCount }) : $t(`admin.feedback.filters.${f}`) }}
      </button>
    </div>

    <p v-if="loading" class="text-sm text-slate-500">
      {{ $t('admin.loading') }}
    </p>
    <p v-else-if="failed" class="text-sm font-semibold text-danger" role="alert">
      {{ $t('admin.feedback.failed') }}
    </p>
    <p v-else-if="shown.length === 0" class="text-sm text-slate-500" data-test="feedback-empty">
      {{ $t('admin.feedback.empty') }}
    </p>
    <ul v-else class="divide-y divide-slate-200 rounded border border-slate-200 bg-surface">
      <li v-for="f in shown" :key="f.id" class="flex flex-wrap items-start gap-3 px-4 py-3 text-sm" data-test="feedback-item">
        <UIcon :name="KIND_ICONS[f.kind]" class="mt-0.5 size-5 shrink-0 text-slate-500" :aria-label="$t(`feedback.kinds.${f.kind}`)" />
        <div class="min-w-0 flex-1">
          <p class="whitespace-pre-line" :class="f.doneAt ? 'text-slate-500' : 'text-slate-900'">{{ f.message }}</p>
          <p class="mt-1 text-xs text-slate-500">
            {{ dateTime(f.createdAt) }} · {{ f.username ?? $t('admin.feedback.deleted') }} ({{ $t(`admin.staff.roles.${f.role}`) }})
            · {{ f.path }} · {{ $t(`admin.feedback.devices.${f.deviceClass}`) }} · {{ $t('nav.version', { version: f.appVersion }) }}
            <template v-if="f.eventName"> · {{ f.eventName }}</template>
            <template v-if="f.errorCode"> · {{ $t('feedback.errorCode', { code: f.errorCode }) }}</template>
          </p>
        </div>
        <button
          type="button"
          class="min-h-[44px] rounded border border-slate-300 px-3"
          :disabled="busyId === f.id"
          data-test="feedback-done"
          @click="setDone(f, f.doneAt === null)"
        >
          {{ f.doneAt === null ? $t('admin.feedback.markDone') : $t('admin.feedback.reopen') }}
        </button>
      </li>
    </ul>
  </main>
</template>
