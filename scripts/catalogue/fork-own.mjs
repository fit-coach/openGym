// Kalokinesis fork: its own exercises take ids from 90001 and come in Polish only, and it
// renames a few catalogue exercises in the Polish pack. Upstream's tests hold the catalogue to full
// translations and naming rules; they leave these entries out through this file. See KALOKINESIS.md.
import fork from '../../catalogue/kalokinesis.json' with { type: 'json' }

export const isForkOwn = id => Number(id) >= 90000
export const FORK_RENAMED = new Set(fork.renamedPl)
