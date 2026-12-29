<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import { GUEST_COMMENT_MAX_CHARS, type GuestFeedback, type GuestRating } from '~/../server/lib/contracts/feedback'

// "Wie war's?" once the table has paid: one tap on a face saves at once, a
// sentence is optional. Closed or answered, it stays as it is for this
// session on this phone (remembered per session id).
const props = defineProps<{ sessionId: string }>()

const FACES: Array<{ rating: GuestRating; icon: string; key: string }> = [
  { rating: 1, icon: 'i-lucide-frown', key: 'bad' },
  { rating: 2, icon: 'i-lucide-meh', key: 'okay' },
  { rating: 3, icon: 'i-lucide-smile', key: 'good' },
]
const KEY = 'guest-feedback'

const api = useApi()
// null = not answered; 'closed' = "not now"; a number = the face given.
const state = ref<GuestRating | 'closed' | null>(null)
const comment = ref('')
const commentSent = ref(false)
const busy = ref(false)
const failed = ref(false)

function remembered(): Record<string, GuestRating | 'closed'> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  }
  catch {
    return {}
  }
}

function remember(value: GuestRating | 'closed') {
  state.value = value
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...remembered(), [props.sessionId]: value }))
  }
  catch { /* asked again after a reload, nothing breaks */ }
}

onMounted(() => {
  state.value = remembered()[props.sessionId] ?? null
})

async function send(body: { rating: GuestRating; comment?: string }) {
  busy.value = true
  failed.value = false
  try {
    const saved = await api.put<GuestFeedback>('/api/feedback/guest', body)
    remember(saved.rating)
    return true
  }
  catch {
    failed.value = true
    return false
  }
  finally {
    busy.value = false
  }
}

async function sendComment() {
  if (typeof state.value !== 'number') return
  if (await send({ rating: state.value, comment: comment.value.trim() })) commentSent.value = true
}
</script>

<template>
  <section v-if="state !== 'closed'" class="rounded-lg border border-slate-200 bg-surface p-3" aria-live="polite" data-test="guest-feedback">
    <div class="flex items-start justify-between gap-2">
      <p class="font-semibold text-slate-900">
        {{ typeof state === 'number' ? $t('guest.feedback.thanks') : $t('guest.feedback.ask') }}
      </p>
      <button
        v-if="state === null"
        type="button"
        class="-m-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded text-slate-500 hover:bg-slate-100"
        :aria-label="$t('guest.feedback.notNow')"
        data-test="guest-feedback-close"
        @click="remember('closed')"
      >
        <UIcon name="i-lucide-x" class="size-5" aria-hidden="true" />
      </button>
    </div>
    <div class="mt-2 flex gap-2" role="group" :aria-label="$t('guest.feedback.ask')">
      <button
        v-for="f in FACES"
        :key="f.rating"
        type="button"
        class="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg border-2 text-sm disabled:opacity-50"
        :class="state === f.rating ? 'border-primary bg-primary text-white' : 'border-slate-200 text-slate-700'"
        :aria-pressed="state === f.rating"
        :disabled="busy"
        :data-rating="f.rating"
        @click="send({ rating: f.rating })"
      >
        <UIcon :name="f.icon" class="size-7" aria-hidden="true" />
        {{ $t(`guest.feedback.faces.${f.key}`) }}
      </button>
    </div>
    <template v-if="typeof state === 'number'">
      <p v-if="commentSent" class="mt-2 text-sm text-slate-600" data-test="guest-feedback-comment-sent">
        {{ $t('guest.feedback.commentSent') }}
      </p>
      <form v-else class="mt-2 flex flex-col gap-2" @submit.prevent="sendComment">
        <label class="flex flex-col gap-1 text-sm text-slate-600">
          {{ $t('guest.feedback.commentLabel') }}
          <textarea
            v-model="comment"
            rows="2"
            :maxlength="GUEST_COMMENT_MAX_CHARS"
            class="rounded border border-slate-300 bg-surface p-2 text-base text-slate-900"
            data-test="guest-feedback-comment"
          />
        </label>
        <button
          type="submit"
          class="min-h-[44px] self-end rounded-lg bg-primary px-4 font-semibold text-white disabled:opacity-50"
          :disabled="busy || comment.trim() === ''"
        >
          {{ $t('guest.feedback.sendComment') }}
        </button>
      </form>
    </template>
    <p v-if="failed" class="mt-2 text-sm text-rose-600" role="alert">
      {{ $t('guest.feedback.failed') }}
    </p>
  </section>
</template>
