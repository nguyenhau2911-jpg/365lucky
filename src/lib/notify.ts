/** Thin wrapper around the browser Notification API (absent on some mobile browsers). */
export type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported'

export function notifyPermission(): NotifyPermission {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

export async function requestNotifyPermission(): Promise<NotifyPermission> {
  if (typeof Notification === 'undefined') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

export function showBrowserNotification(title: string, body: string): void {
  if (notifyPermission() !== 'granted') return
  try {
    new Notification(title, { body, tag: 'lucky365-draw-turn' })
  } catch {
    /* some browsers only allow notifications from a service worker */
  }
}

const LAST_KEY = 'lucky365-last-notified-day'

export function lastNotifiedDay(): number {
  try {
    return Number(localStorage.getItem(LAST_KEY) ?? '0') || 0
  } catch {
    return 0
  }
}

export function markNotifiedDay(day: number): void {
  try {
    localStorage.setItem(LAST_KEY, String(day))
  } catch {
    /* storage unavailable */
  }
}
