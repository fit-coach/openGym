// Kalokinesis fork: who gets the short screens. A client is a signed-in profile of the branded app
// that neither trains anyone nor runs the server; they see a few settings and a one-card trainer
// page, with everything else one tap away. Trainers and admins keep upstream's full screens.
import { BRANDED } from './brand.ts'

interface Who { admin?: boolean }
interface Roles { trainers?: { on?: boolean; roles?: { trainer?: boolean; lead?: boolean } } }

export function isClient(user: Who | null | undefined, config: Roles | null | undefined, branded = BRANDED): boolean {
  const r = config?.trainers?.on ? config.trainers.roles : undefined
  return branded && !!user && !user.admin && !r?.trainer && !r?.lead
}

/** The settings a client starts with (ids of settings-pages.js); the rest is behind "All settings". */
export const CLIENT_SETTINGS = ['trainer', 'alerts', 'reminders', 'units', 'look', 'about']
