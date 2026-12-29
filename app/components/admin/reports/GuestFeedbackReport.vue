<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { useFormat } from '~/composables/useFormat'
import type { GuestFeedbackReport } from '~/../server/lib/contracts/feedback'

// "Wie war's?": how the guests rated the evening, per hour next to the wait
// times, and every sentence they wrote. Rehearsal ratings are left out.
const props = defineProps<{ eventId: string }>()

const api = useApi()
const { dateTime, hour } = useFormat()
const report = ref<GuestFeedbackReport | null>(null)
const COLUMNS = [
  { key: 'bad', icon: 'i-lucide-frown' },
  { key: 'okay', icon: 'i-lucide-meh' },
  { key: 'good', icon: 'i-lucide-smile' },
] as const
const FACE = { 1: 'i-lucide-frown', 2: 'i-lucide-meh', 3: 'i-lucide-smile' } as const

const count = computed(() => (report.value ? report.value.total.bad + report.value.total.okay + report.value.total.good : 0))

onMounted(async () => {
  report.value = await api.get<GuestFeedbackReport>(`/api/admin/events/${props.eventId}/guest-feedback`)
})
</script>

<template>
  <section class="mb-6 min-w-0 rounded border border-slate-200 bg-surface p-4" data-test="guest-feedback-report">
    <header class="mb-3 flex items-center justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold text-slate-700">
          {{ $t('admin.reports.sections.guestFeedback') }}
        </h2>
        <p class="text-xs text-slate-500">
          {{ $t('admin.reports.guestFeedback.hint', { n: count }) }}
        </p>
      </div>
      <a
        :href="`/api/admin/events/${eventId}/guest-feedback?format=csv`"
        class="inline-flex min-h-[36px] items-center rounded border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        download
      >CSV</a>
    </header>
    <p v-if="report && count === 0" class="text-sm text-slate-500">
      {{ $t('admin.reports.guestFeedback.empty') }}
    </p>
    <div v-else-if="report" class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th class="py-2 pr-3">
              {{ $t('admin.reports.guestFeedback.hour') }}
            </th>
            <th v-for="c in COLUMNS" :key="c.key" class="py-2 pr-3 text-right">
              <UIcon :name="c.icon" class="size-4" :aria-label="$t(`guest.feedback.faces.${c.key}`)" />
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="h in report.perHour" :key="h.hour" class="border-b border-slate-100">
            <td class="py-1 pr-3">
              {{ hour(h.hour) }}
            </td>
            <td v-for="c in COLUMNS" :key="c.key" class="py-1 pr-3 text-right tabular-nums">
              {{ h[c.key] }}
            </td>
          </tr>
          <tr class="font-semibold" data-test="guest-feedback-total">
            <td class="py-1 pr-3">
              {{ $t('admin.reports.guestFeedback.total') }}
            </td>
            <td v-for="c in COLUMNS" :key="c.key" class="py-1 pr-3 text-right tabular-nums">
              {{ report.total[c.key] }}
            </td>
          </tr>
        </tbody>
      </table>
      <ul v-if="report.comments.length > 0" class="mt-3 space-y-2" data-test="guest-feedback-comments">
        <li v-for="(c, i) in report.comments" :key="i" class="flex gap-2 text-sm">
          <UIcon :name="FACE[c.rating]" class="mt-0.5 size-4 shrink-0 text-slate-500" :aria-label="$t(`guest.feedback.faces.${['bad', 'okay', 'good'][c.rating - 1]}`)" />
          <span class="min-w-0">
            <span class="whitespace-pre-line text-slate-900">{{ c.comment }}</span>
            <span class="block text-xs text-slate-500">{{ dateTime(c.createdAt) }} · {{ $t('admin.reports.guestFeedback.table', { table: c.tableNo }) }}</span>
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>
