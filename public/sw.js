// Runko service worker: reminders only. It caches nothing, so an update of
// the app is never held back by it.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    /* an empty push still has to show something */
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Runko', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      tag: 'runko-daily',
      data: { url: data.url || '/' },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Only ever our own pages.
  const url = new URL(event.notification.data?.url || '/', self.location.origin)
  const target = url.origin === self.location.origin ? url.href : self.location.origin
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => {
      const tab = open[0]
      return tab ? tab.focus().then(() => tab.navigate(target)).catch(() => self.clients.openWindow(target)) : self.clients.openWindow(target)
    })
  )
})
