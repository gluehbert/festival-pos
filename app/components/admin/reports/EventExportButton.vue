<script setup lang="ts">
import { ref } from 'vue'
import { downloadFile } from '~/utils/download-report'

// Everything the event booked as one JSON file, for the club's own records
// or a move to another system.
const props = defineProps<{ eventId: string }>()
const busy = ref(false)
const failed = ref(false)

async function onClick() {
  busy.value = true
  failed.value = false
  try {
    await downloadFile(`/api/admin/events/${props.eventId}/export`, `event-${new Date().toISOString().slice(0, 10)}.json`)
  }
  catch {
    failed.value = true
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <span class="inline-flex flex-col items-end">
    <button
      type="button"
      data-test="event-export"
      :disabled="busy"
      class="min-h-[36px] rounded border border-slate-300 bg-surface px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      @click="onClick"
    >
      {{ $t('admin.reports.exportAll') }}
    </button>
    <span v-if="failed" class="mt-1 text-xs text-rose-600" role="alert">{{ $t('admin.reports.exportFailed') }}</span>
  </span>
</template>
