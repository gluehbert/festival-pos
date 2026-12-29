<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useBranding } from '~/composables/useBranding'
import { useUpdateAvailable } from '~/composables/useUpdateAvailable'
import HeaderMenu from '~/components/common/HeaderMenu.vue'
import AlertBell from '~/components/common/AlertBell.vue'
import AlertFlash from '~/components/common/AlertFlash.vue'
import SoundLockedBanner from '~/components/common/SoundLockedBanner.vue'
import DisplayMenu from '~/components/production/DisplayMenu.vue'
import { useAuthStore } from '~/stores/auth'
import EventLogo from '~/components/common/EventLogo.vue'
import LegalFooter from '~/components/common/LegalFooter.vue'
import PasskeyOffer from '~/components/staff/PasskeyOffer.vue'
import CashOpenPrompt from '~/components/staff/CashOpenPrompt.vue'
import FeedbackDialog from '~/components/common/FeedbackDialog.vue'

const route = useRoute()
const auth = useAuthStore()
// Guest-facing pages get the Impressum/Datenschutz footer, staff screens not.
const isGuestPage = computed(() => !/^\/(staff|admin|production)(\/|$)/.test(route.path))
// Alerts only sound on the working screens (service, kitchen, bar).
const showBell = computed(() => auth.isAuthenticated && /^\/(staff|production)(\/|$)/.test(route.path))
// Zoom, fullscreen and screen-on for the kitchen/bar screen.
const showDisplay = computed(() => auth.isAuthenticated && /^\/production(\/|$)/.test(route.path))
// On a phone the kitchen/bar station name needs the room: the logo alone names the event.
const stationTitle = computed(() => /^\/production(\/|$)/.test(route.path))
const { branding } = useBranding()
const isOnline = ref(true)
const { updateAvailable, updating, applyUpdate } = useUpdateAvailable()

function syncOnline() {
  if (typeof navigator !== 'undefined') {
    isOnline.value = navigator.onLine
  }
}

onMounted(() => {
  syncOnline()
  if (typeof window !== 'undefined') {
    window.addEventListener('online', syncOnline)
    window.addEventListener('offline', syncOnline)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', syncOnline)
    window.removeEventListener('offline', syncOnline)
  }
})
</script>

<template>
  <div class="min-h-screen bg-app text-slate-900">
    <!-- relative: the kitchen/bar display menu hangs from the header's right edge.
         flex-wrap: on a phone the page title gets a row of its own. -->
    <header class="relative flex flex-wrap items-center justify-between gap-x-3 bg-surface px-4 py-2">
      <NuxtLink to="/" class="flex min-w-0 items-center gap-2 text-sm font-semibold text-brand-ink">
        <EventLogo :branding="branding" alt="" img-class="h-8 w-auto max-w-24 object-contain" />
        <span class="truncate" :class="[branding.eventName ? '' : 'uppercase tracking-widest', stationTitle ? 'hidden sm:inline' : '']">
          {{ branding.eventName ?? 'Festival POS' }}
        </span>
      </NuxtLink>
      <!-- Pages that need every pixel (kitchen/bar) put their title here. On a
           phone it sits under logo and icons, so "Kuchen & Kaffee" is not cut
           off by the station tools; from tablet width on it stays in one row. -->
      <div id="page-title" class="order-last flex min-w-0 basis-full items-center empty:hidden sm:order-none sm:flex-1 sm:basis-auto" />
      <div class="flex shrink-0 items-center gap-1">
        <div id="page-tools" class="flex items-center gap-1" />
        <DisplayMenu v-if="showDisplay" />
        <AlertBell v-if="showBell" />
        <HeaderMenu />
      </div>
    </header>
    <div class="h-0.5 bg-linear-to-r from-brand via-brand-shift/50 to-slate-200" aria-hidden="true" />
    <div
      v-if="branding.trialMode"
      class="bg-amber-400 px-4 py-1 text-center text-sm font-bold uppercase tracking-wide text-black"
      data-test="trial-banner"
    >
      {{ $t('common.trialBanner') }}
    </div>
    <SoundLockedBanner v-if="showBell" />
    <div v-if="!isOnline" class="bg-amber-500 px-4 py-1 text-center text-sm font-semibold text-white">
      {{ $t('common.offline') }}
    </div>
    <div
      v-if="updateAvailable"
      class="flex flex-wrap items-center justify-center gap-3 bg-success px-4 py-1 text-sm text-white"
      role="status"
      data-test="update-banner"
    >
      <span>{{ $t('common.updateAvailable') }}</span>
      <button
        type="button"
        class="min-h-[44px] rounded-lg border-2 border-white px-4 font-semibold hover:bg-white/10 disabled:opacity-60"
        :disabled="updating"
        @click="applyUpdate"
      >
        {{ $t('common.reload') }}
      </button>
    </div>
    <PasskeyOffer v-if="!isGuestPage" />
    <main>
      <slot />
    </main>
    <LegalFooter v-if="isGuestPage" />
    <AlertFlash v-if="showBell" />
    <CashOpenPrompt v-if="!isGuestPage" />
    <FeedbackDialog v-if="auth.isAuthenticated" />
  </div>
</template>
