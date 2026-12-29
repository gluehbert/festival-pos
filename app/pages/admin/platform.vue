<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from '#imports'
import AdminToast from '~/components/admin/AdminToast.vue'
import { ensureAdmin, useAdminToast } from '~/composables/useAdminPage'
import { useApi } from '~/composables/useApi'
import type { CreateTenant, TenantDto } from '~/../server/lib/contracts/tenant'

// Platform admins (PLATFORM_ADMIN_IDS) create and suspend tenants here; the
// page shows nothing of a tenant's own data.
const FIRST_TENANT = '00000000-0000-4000-8000-000000000001'
const { t } = useI18n()
const toast = useAdminToast()
const api = useApi()
const tenants = ref<TenantDto[]>([])
const state = ref<'loading' | 'ready' | 'forbidden'>('loading')
const busyId = ref<string | null>(null)
const form = reactive<CreateTenant>({ name: '', slug: '', kind: 'club', adminUsername: '', adminPassword: '' })
const created = ref<{ name: string; loginUrl: string } | null>(null)
const origin = computed(() => (import.meta.client ? window.location.origin : ''))

onMounted(async () => {
  if (!(await ensureAdmin())) return
  try {
    tenants.value = (await api.get<{ tenants: TenantDto[] }>('/api/platform/tenants')).tenants
    state.value = 'ready'
  }
  catch {
    state.value = 'forbidden'
  }
})

const errorText = (e: unknown) => (e as { data?: { message?: string } })?.data?.message ?? t('admin.platform.failed')

async function create() {
  try {
    const row = await api.post<TenantDto>('/api/platform/tenants', { ...form })
    tenants.value = [...tenants.value, row].sort((a, b) => a.name.localeCompare(b.name))
    created.value = { name: row.name, loginUrl: `${origin.value}/b/${row.slug}/staff/login` }
    Object.assign(form, { name: '', slug: '', adminUsername: '', adminPassword: '' })
  }
  catch (e) {
    toast.failure(errorText(e))
  }
}

async function toggle(row: TenantDto) {
  busyId.value = row.id
  try {
    const status = row.status === 'active' ? 'suspended' : 'active'
    const updated = await api.patch<TenantDto>(`/api/platform/tenants/${row.id}`, { status })
    tenants.value = tenants.value.map((x) => (x.id === row.id ? updated : x))
    toast.success(t(status === 'active' ? 'admin.platform.activated' : 'admin.platform.suspended', { name: row.name }))
  }
  catch (e) {
    toast.failure(errorText(e))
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
        {{ $t('admin.platform.kicker') }}
      </p>
      <h1 class="text-2xl font-bold text-slate-900">
        {{ $t('admin.platform.title') }}
      </h1>
    </header>

    <p v-if="state === 'loading'" class="text-sm text-slate-500">
      {{ $t('admin.loading') }}
    </p>
    <p v-else-if="state === 'forbidden'" class="text-sm text-slate-600" data-test="platform-forbidden">
      {{ $t('admin.platform.forbidden') }}
    </p>
    <template v-else>
      <section class="mb-6">
        <h2 class="mb-2 text-sm font-semibold text-slate-700">
          {{ $t('admin.platform.new') }}
        </h2>
        <form class="grid gap-3 rounded border border-slate-200 bg-surface p-4 sm:grid-cols-2" @submit.prevent="create">
          <label class="text-sm">{{ $t('admin.platform.name') }}
            <input v-model="form.name" required maxlength="80" class="mt-1 block min-h-[44px] w-full rounded border border-slate-300 px-2">
          </label>
          <label class="text-sm">{{ $t('admin.platform.slug') }}
            <input v-model="form.slug" required pattern="[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?" class="mt-1 block min-h-[44px] w-full rounded border border-slate-300 px-2">
            <span class="text-xs text-slate-500">{{ $t('admin.platform.slugHint') }}</span>
          </label>
          <label class="text-sm">{{ $t('admin.platform.kind') }}
            <select v-model="form.kind" class="mt-1 block min-h-[44px] w-full rounded border border-slate-300 px-2">
              <option value="club">{{ $t('admin.platform.kinds.club') }}</option>
              <option value="gastro">{{ $t('admin.platform.kinds.gastro') }}</option>
            </select>
          </label>
          <span />
          <label class="text-sm">{{ $t('admin.platform.adminUsername') }}
            <input v-model="form.adminUsername" required autocomplete="off" class="mt-1 block min-h-[44px] w-full rounded border border-slate-300 px-2">
          </label>
          <label class="text-sm">{{ $t('admin.platform.adminPassword') }}
            <input v-model="form.adminPassword" required minlength="12" type="password" autocomplete="new-password" class="mt-1 block min-h-[44px] w-full rounded border border-slate-300 px-2">
          </label>
          <div class="sm:col-span-2">
            <button type="submit" class="min-h-[44px] rounded bg-primary px-4 text-sm font-semibold text-white">
              {{ $t('admin.platform.create') }}
            </button>
          </div>
        </form>
        <p v-if="created" class="mt-3 rounded bg-emerald-50 p-3 text-sm text-emerald-800" role="status" data-test="platform-created">
          {{ $t('admin.platform.created', { name: created.name }) }}
          <span class="block break-all font-mono">{{ created.loginUrl }}</span>
        </p>
      </section>

      <section>
        <h2 class="mb-2 text-sm font-semibold text-slate-700">
          {{ $t('admin.platform.list') }}
        </h2>
        <ul class="divide-y divide-slate-200 rounded border border-slate-200 bg-surface">
          <li v-for="row in tenants" :key="row.id" class="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span class="min-w-40 font-semibold" :class="row.status === 'active' ? 'text-slate-900' : 'text-slate-500 line-through'">{{ row.name }}</span>
            <span class="font-mono text-xs text-slate-600">/b/{{ row.slug }}</span>
            <span class="flex-1 text-xs text-slate-500">{{ $t(`admin.platform.kinds.${row.kind}`) }} · {{ $t(`admin.platform.statuses.${row.status}`) }}</span>
            <button
              v-if="row.id !== FIRST_TENANT"
              type="button"
              class="min-h-[44px] rounded px-3 font-semibold"
              :class="row.status === 'active' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'"
              :disabled="busyId === row.id"
              @click="toggle(row)"
            >
              {{ row.status === 'active' ? $t('admin.platform.suspend') : $t('admin.platform.activate') }}
            </button>
          </li>
        </ul>
      </section>
    </template>
    <AdminToast />
  </main>
</template>
