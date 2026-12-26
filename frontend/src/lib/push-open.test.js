import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { appHash, startPushOpen } from './push-open.ts'

// public/sw.js in a stand-in worker, with the windows that are open.
function worker(windows) {
  const on = {}, log = { shown: null, opened: null }
  const self = {
    addEventListener: (type, fn) => { on[type] = fn },
    clients: { matchAll: async () => windows, openWindow: async u => { log.opened = u } },
    registration: { getNotifications: async () => [], showNotification: async (title, o) => { log.shown = { title, ...o } } }
  }
  new Function('self', 'location', 'caches', readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'))(self, { origin: 'https://gym.test', href: 'https://gym.test/sw.js' }, {})
  const fire = (type, ev) => { let p; on[type]({ ...ev, waitUntil: x => { p = x } }); return p }
  return { log, async tap(url) {
    await fire('push', { data: { json: () => ({ title: 'x', url }) } })
    await fire('notificationclick', { notification: { close() {}, data: log.shown.data } })
  } }
}
const win = () => { const w = { focused: 0, got: [], focus: async () => { w.focused++; return w }, postMessage: m => w.got.push(m) }; return w }

describe('tapping a notification (Kalokinesis fork)', () => {
  it('takes the open app to what it is about', async () => {
    const w = win(), s = worker([w])
    await s.tap('#/trainer/m/u_1')
    expect(w.focused).toBe(1)
    expect(w.got).toEqual([{ type: 'open', url: '#/trainer/m/u_1' }])
  })
  it('starts the app there when it is closed', async () => {
    const s = worker([])
    await s.tap('#/trainer/m/u_1')
    expect(s.log.opened).toBe('./#/trainer/m/u_1')
  })
  it('without an address, or with one outside the app, only brings the app forward', async () => {
    for (const url of [undefined, 'https://evil.test/', '//evil.test', '#//evil:x']) {
      const w = win()
      await worker([w]).tap(url)
      expect(w.focused).toBe(1)
      expect(w.got).toEqual([])
      const closed = worker([])
      await closed.tap(url)
      expect(closed.log.opened).toBe('./')
    }
  })
  it('the page follows the message, and nothing else', () => {
    let hear
    const loc = { hash: '#/settings' }
    startPushOpen({ addEventListener: (_t, fn) => { hear = fn } }, loc)
    hear({ data: { type: 'other', url: '#/home' } }); hear({ data: { type: 'open', url: 'javascript:1' } }); hear({ data: null })
    expect(loc.hash).toBe('#/settings')
    hear({ data: { type: 'open', url: '#/trainer/m/u_1' } })
    expect(loc.hash).toBe('#/trainer/m/u_1')
    let reloads = 0
    loc.reload = () => { reloads++ }
    hear({ data: { type: 'open', url: '#/trainer/m/u_1' } })
    expect(reloads).toBe(1)
    expect(appHash('#/settings/trainer')).toBe('#/settings/trainer')
  })
})
