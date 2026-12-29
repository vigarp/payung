interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function usePwa() {
  const isOffline = ref(false)
  const canInstall = ref(false)
  let deferredPrompt: BeforeInstallPromptEvent | null = null

  function handleOnline() {
    isOffline.value = false
  }

  function handleOffline() {
    isOffline.value = true
  }

  function handleBeforeInstall(event: Event) {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    canInstall.value = true
  }

  async function installApp(): Promise<boolean> {
    if (!deferredPrompt) return false
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    deferredPrompt = null
    canInstall.value = false
    return choice.outcome === 'accepted'
  }

  onMounted(() => {
    isOffline.value = !navigator.onLine
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('beforeinstallprompt', handleBeforeInstall)

    if ('serviceWorker' in navigator) {
      if (import.meta.dev) {
        // Never keep a Service Worker active during local development (prevents stale /_nuxt/ hydration)
        navigator.serviceWorker
          .getRegistrations()
          .then(regs => Promise.all(regs.map(r => r.unregister())))
          .catch(() => undefined)
        if ('caches' in window) {
          caches
            .keys()
            .then(keys => Promise.all(keys.filter(k => k.startsWith('payung-')).map(k => caches.delete(k))))
            .catch(() => undefined)
        }
      } else {
        navigator.serviceWorker.register('/sw.js').catch(() => undefined)
      }
    }
  })

  onBeforeUnmount(() => {
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('offline', handleOffline)
    window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
  })

  return {
    isOffline: readonly(isOffline),
    canInstall: readonly(canInstall),
    installApp
  }
}
