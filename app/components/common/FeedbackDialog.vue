<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useRuntimeConfig } from '#imports'
import ConfirmDialog from '~/components/common/ConfirmDialog.vue'
import { useApi } from '~/composables/useApi'
import { deviceClass, useFeedback } from '~/composables/useFeedback'
import { apiError } from '~/utils/api-error'
import { FEEDBACK_MAX_CHARS, type FeedbackKind } from '~/../server/lib/contracts/feedback'

// A helper tells the admin about a problem, an idea or praise. The app adds
// page, version and device itself, so the text can stay short.
const KINDS: FeedbackKind[] = ['problem', 'idea', 'praise']
const KIND_ICONS: Record<FeedbackKind, string> = { problem: 'i-lucide-bug', idea: 'i-lucide-lightbulb', praise: 'i-lucide-thumbs-up' }

const api = useApi()
const route = useRoute()
const version = useRuntimeConfig().public.version
const feedback = useFeedback()
const kind = ref<FeedbackKind>('problem')
const message = ref('')
const busy = ref(false)
const failed = ref<string | null>(null)
const thanks = ref(false)

watch(feedback.open, (open) => {
  if (!open) return
  kind.value = 'problem'
  message.value = ''
  failed.value = null
})

const empty = computed(() => message.value.trim().length === 0)

async function send() {
  busy.value = true
  failed.value = null
  try {
    await api.post('/api/feedback/app', {
      kind: kind.value,
      message: message.value.trim(),
      path: route.path,
      appVersion: String(version),
      deviceClass: deviceClass(window.innerWidth),
      errorCode: feedback.errorCode.value,
    })
    feedback.hide()
    thanks.value = true
    setTimeout(() => (thanks.value = false), 3000)
  }
  catch (e) {
    failed.value = apiError(e).code === 'RATE_LIMITED' ? 'feedback.tooMany' : 'feedback.failed'
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <ConfirmDialog
    :open="feedback.open.value"
    :title="$t('feedback.title')"
    :confirm-label="$t('feedback.send')"
    :busy="busy"
    :confirm-disabled="empty"
    @confirm="send"
    @cancel="feedback.hide()"
  >
    <div class="flex flex-col gap-3" data-test="feedback-dialog">
      <p>{{ $t('feedback.intro') }}</p>
      <div role="radiogroup" :aria-label="$t('feedback.kindLabel')" class="flex gap-1">
        <button
          v-for="k in KINDS"
          :key="k"
          type="button"
          role="radio"
          :aria-checked="kind === k"
          :data-kind="k"
          class="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded border px-2"
          :class="kind === k ? 'border-primary bg-primary text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-100'"
          @click="kind = k"
        >
          <UIcon :name="KIND_ICONS[k]" class="size-4" aria-hidden="true" />
          {{ $t(`feedback.kinds.${k}`) }}
        </button>
      </div>
      <p v-if="feedback.errorCode.value" class="text-xs text-slate-500" data-test="feedback-error-code">
        {{ $t('feedback.errorCode', { code: feedback.errorCode.value }) }}
      </p>
      <label class="flex flex-col gap-1">
        <span class="text-xs text-slate-500">{{ $t('feedback.messageLabel') }}</span>
        <textarea
          v-model="message"
          rows="4"
          :maxlength="FEEDBACK_MAX_CHARS"
          class="rounded border border-slate-300 bg-surface p-2 text-base"
          data-test="feedback-message"
        />
      </label>
      <p class="text-xs text-slate-500">{{ $t('feedback.context') }}</p>
      <p v-if="failed" class="text-sm font-semibold text-danger" role="alert">{{ $t(failed) }}</p>
    </div>
  </ConfirmDialog>
  <div
    v-if="thanks"
    class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-success px-4 py-2 text-sm font-semibold text-white shadow-lg"
    role="status"
    data-test="feedback-thanks"
  >
    {{ $t('feedback.thanks') }}
  </div>
</template>
