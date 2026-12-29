import { readonly, ref } from 'vue'

// "Feedback on the app": one dialog for the whole app, opened from the header
// menu, or from an error message with its code filled in.
const open = ref(false)
const errorCode = ref<string | null>(null)

function show(code: string | null = null): void {
  errorCode.value = code
  open.value = true
}

function hide(): void {
  open.value = false
}

export function useFeedback() {
  return { open: readonly(open), errorCode: readonly(errorCode), show, hide }
}

// What kind of screen it was sent from: the admin reads it next to the page.
export function deviceClass(width: number): 'phone' | 'tablet' | 'desktop' {
  if (width < 640) return 'phone'
  return width < 1024 ? 'tablet' : 'desktop'
}
