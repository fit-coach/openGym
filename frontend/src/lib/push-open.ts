// Kalokinesis fork: a tapped notification opens what it is about. The worker (public/sw.js) brings
// the app forward and posts { type: 'open', url: '#/…' }; this takes the open app there. Only an
// address inside the app counts, so a push can never send anyone to another site.
export const appHash = (url: unknown): string => (typeof url === 'string' && /^#\/[\w\-./%~=&?]*$/.test(url) ? url : '')

export function startPushOpen(sw: ServiceWorkerContainer | undefined = globalThis.navigator?.serviceWorker, loc: { hash: string; reload?: () => void } = globalThis.location): void {
  if (!sw) return
  sw.addEventListener('message', (e: MessageEvent) => {
    const hash = e.data?.type === 'open' ? appHash(e.data.url) : ''
    if (!hash) return
    if (loc.hash === hash) loc.reload?.()   // already there, with what it showed before the news
    else loc.hash = hash
  })
  sw.startMessages?.()
}
