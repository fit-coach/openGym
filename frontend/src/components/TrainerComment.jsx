// Kalokinesis fork: the sheet a client writes to their trainer in, from the row between
// "Add exercise" and the session note (views/Workout.jsx). Sending and the queue are lib/trainer-comments.ts.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { exOr } from '../lib/exercises.ts'
import { exerciseNameClass, exerciseNameFor } from '../lib/i18n.js'
import { exerciseNameText, fmtDate, todayISO } from '../lib/format.ts'
import { setLabel } from '../lib/history/labels.ts'
import { folderOf } from '../lib/routine-folders.js'
import { useSheetKeyboard } from '../lib/use-sheet-keyboard.js'
import { hasTrainer, ownComments, sendComment, tc, waitingFor } from '../lib/trainer-comments.ts'
import { menuSheet } from '../sheets.jsx'
import { Button } from './ui.jsx'
import Icon from './Icon.jsx'

const two = n => String(n).padStart(2, '0')
const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }

/** What the trainer is told besides the words: day, plan, workout, exercise and the sets so far. */
export function commentContext(S, entryIdx, now = new Date()) {
  const A = S.active, entry = A.entries[entryIdx]
  const ids = A.routineIds || (A.routineId ? [A.routineId] : [])
  const plans = [...new Set((S.routines || []).filter(r => ids.includes(r.id)).map(folderOf).filter(Boolean))]
  const done = (entry.sets || []).filter(s => s.done && s.phase !== 'warmup' && !s.warmup)
  return {
    d: A.editingWorkoutId && A.start ? dayOf(A.start) : todayISO(), time: A.editingWorkoutId ? '' : `${two(now.getHours())}:${two(now.getMinutes())}`,
    workoutId: String(A.id || ''), ex: String(entry.id), exName: exerciseNameText(exOr(entry.id)),
    workout: A.name || '', plan: plans.join(', '),
    sets: done.map(s => setLabel(entry.id, s, entry.target, null, S.unit === 'lb' ? 'lb' : 'kg')).join(', '),
  }
}

function TrainerComment({ entryIdx, close }) {
  const ref = useRef(null)
  const onFocus = useSheetKeyboard(ref)
  const entry = useStore(s => s.S.active?.entries?.[entryIdx])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [before, setBefore] = useState([])
  const id = entry?.id
  useEffect(() => {
    let on = true
    if (id) ownComments().then(d => { if (on) setBefore((d.comments || []).filter(c => c.ex === String(id)).slice(0, 5)) }).catch(() => {})
    return () => { on = false }
  }, [id])
  useEffect(() => { if (!entry) close() }, [!entry])
  if (!entry) return null
  const ex = exOr(entry.id)
  const waiting = waitingFor(String(entry.id))
  const send = async () => {
    setBusy(true)
    const r = await sendComment({ ...commentContext(useStore.getState().S, entryIdx), text: text.trim() })
    const toast = useUI.getState().toast
    if (r === 'sent' || r === 'queued') {
      close()
      toast(r === 'sent' ? tc('Sent to your trainer') : tc('No internet. It goes out by itself when you are back online.'))
      return
    }
    setBusy(false)
    toast(r === 'no-trainer' ? tc('You are not connected to a trainer.') : tc('It could not be sent. Try again.'))
  }
  return <>
    <h3>{tc('Comment for your trainer')}</h3>
    <div className={exerciseNameClass(ex)} style={{ fontWeight: 600, marginBottom: 8 }}>{exerciseNameFor(ex)}</div>
    <textarea ref={ref} className="input" rows={4} maxLength={2000} value={text} aria-label={tc('Comment for your trainer')}
      placeholder={tc('What should your trainer know about this exercise?')} onFocus={onFocus} onChange={e => setText(e.target.value)} />
    <div className="small muted" style={{ margin: '6px 0 14px' }}>{tc('Your trainer will see this.')}</div>
    <Button variant="primary" disabled={busy || !text.trim()} onClick={send}>{busy ? tc('Sending…') : tc('Send')}</Button>
    {(before.length > 0 || waiting.length > 0) && <div style={{ marginTop: 18 }}>
      <div className="small muted" style={{ marginBottom: 6 }}>{tc('Earlier comments')}</div>
      {waiting.map(c => <p key={c.id} style={{ margin: '0 0 8px', whiteSpace: 'pre-wrap' }}><span className="small muted">{tc('waiting for internet')}: </span>{c.text}</p>)}
      {before.filter(c => !waiting.some(w => w.id === c.id)).map(c => <p key={c.id} style={{ margin: '0 0 8px', whiteSpace: 'pre-wrap' }}><span className="small muted">{c.d ? fmtDate(c.d) + ': ' : ''}</span>{c.text}</p>)}
    </div>}
  </>
}

const open = entryIdx => useUI.getState().openSheet(close => <TrainerComment entryIdx={entryIdx} close={close} />)

/** The row at the end of the workout, or nothing when there is no trainer to write to. */
export function TrainerCommentRow({ entries, at }) {
  if (!at.length || !hasTrainer()) return null
  const one = at.length === 1 ? exOr(entries[at[0]].id) : null
  const start = () => one ? open(at[0]) : menuSheet({
    title: tc('Which exercise?'),
    sections: [{ items: at.map(i => ({ icon: 'chat', label: exerciseNameText(exOr(entries[i].id)), onClick: () => open(i) })) }],
  })
  return <button type="button" className="lrow tap wk-end-row" onClick={start}>
    <Icon name="chat" className="wk-end-i" />
    <span className="lrow-m">
      <span className="lrow-t">{tc('Comment for your trainer')}</span>
      {one && <span className={'lrow-s ' + exerciseNameClass(one)}>{exerciseNameFor(one)}</span>}
    </span>
    <Icon name="chevronRight" className="lrow-c" />
  </button>
}
