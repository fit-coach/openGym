/* Kalokinesis fork: a member's notes reach their trainer as news. When a member's document is saved
 * with a note that was not in it before (on an exercise, on one set, on the workout, or on a day),
 * the trainers who may see their workouts and notes get a push, and the member carries a "new note"
 * flag in the dashboard until the trainer opens them.
 *
 * Only a fingerprint of a note is kept (share/<uid>.json, `notes`), never its words, and the push
 * names the member and the workout but not the note: a lock screen is not the place for it. */
import crypto from 'node:crypto';

const DAY = 86400000;
const isISO = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const words = v => (typeof v === 'string' ? v.trim() : '');
const print = (...parts) => crypto.createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 16);
export const workoutKey = w => String(w.id ?? `${w.d}|${w.start}`);

/** Every note in a document that falls on or after `since`: Map(fingerprint -> { k, wid?, d, name? }). */
export function notesIn(S, since = '') {
  const out = new Map();
  const add = (n, ...parts) => { const k = print(...parts); if (!out.has(k)) out.set(k, { k, ...n }); };
  for (const w of list(S?.workouts)) {
    if (!isISO(w.d) || w.d < since) continue;
    const wid = workoutKey(w), n = { wid, d: w.d, name: words(w.name).slice(0, 60) };
    if (words(w.note)) add(n, wid, 'workout', words(w.note));
    for (const e of list(w.entries)) {
      if (words(e.note)) add(n, wid, String(e.id), words(e.note));
      for (const s of list(e.sets)) if (words(s.note)) add(n, wid, String(e.id), 'set', words(s.note));
    }
  }
  const days = S?.dayNotes && typeof S.dayNotes === 'object' && !Array.isArray(S.dayNotes) ? S.dayNotes : {};
  for (const [d, v] of Object.entries(days)) if (isISO(d) && d >= since && words(v?.text)) add({ d }, 'day', d, words(v.text));
  return out;
}

const COPY = {
  en: { title: '{0} left a note', workout: 'Workout: {1}', day: 'A note on a day. Open the app to read it.' },
  pl: { title: '{0}: nowa notatka', workout: 'Trening: {1}', day: 'Notatka do dnia. Otwórz aplikację, żeby przeczytać.' }
};
export function clientNotePush(lang, member, note) {
  const c = COPY[String(lang || '').split('-')[0]] || COPY.en;
  const fill = s => s.replace('{0}', member.name || '').replace('{1}', note.name || '');
  return { title: fill(c.title), body: note.name ? fill(c.workout) : note.wid ? '' : c.day, tag: 'client-note-' + member.id, url: '#/trainer/m/' + encodeURIComponent(member.id) };
}

/** `recentDays`: a note on an older workout (an import, a restored backup) is not news.
 *  `quietMs`: one workout rings once in that time, however often its note is reworded. */
export function createClientNotes({ org, perms, log, userById, langOf = () => 'en', sendPush = () => {}, on = () => true, now = Date.now, recentDays = 14, quietMs = 10 * 60000 }) {
  const rang = new Map(); // trainer|member|workout -> when
  const since = () => new Date(now() - recentDays * DAY).toISOString().slice(0, 10);
  const sees = (trainer, memberId) => ['workouts', 'notes'].every(c => perms.can(trainer, 'view', { memberId }, c).ok);
  const trainersOf = memberId => org.get().grants
    .filter(g => g.kind === 'trainer' && g.memberId === memberId && g.status === 'active')
    .map(g => userById(g.granteeId)).filter(u => u && !u.disabled && sees(u, memberId));

  return {
    /** A member's own save: `cur` the document before it (null: their first), `next` the one stored. */
    onSave(memberId, cur, next) {
      if (!on()) return [];
      const trainers = trainersOf(memberId);
      if (!trainers.length || !cur) return [];
      const from = since(), had = notesIn(cur, from);
      const fresh = [...notesIn(next, from).values()].filter(n => !had.has(n.k));
      if (!fresh.length) return [];
      log.addNotes(memberId, fresh.map(({ k, wid, d }) => ({ k, d, ...(wid ? { wid } : {}) })));
      const member = userById(memberId), last = fresh.reduce((a, b) => (b.d >= a.d ? b : a));
      for (const [k, t] of rang) if (now() - t > quietMs) rang.delete(k);
      for (const tr of trainers) {
        const key = `${tr.id}|${memberId}|${last.wid || last.d}`;
        if (rang.has(key)) continue;
        rang.set(key, now());
        try { Promise.resolve(sendPush(tr.id, clientNotePush(langOf(tr.id), member, last))).catch(e => console.error('client note push', e.message)); }
        catch (e) { console.error('client note push', e.message); }
      }
      return fresh;
    },
    /** The notes this trainer has not opened yet, as long as they are still in the document. */
    unseen(trainer, memberId, S) {
      if (!S || !sees(trainer, memberId)) return [];
      const { items, seen } = log.notes(memberId);
      const mine = items.filter(n => n.at > (seen[trainer.id] || 0));
      if (!mine.length) return [];
      const there = notesIn(S);
      return mine.filter(n => there.has(n.k)).map(n => ({ d: n.d, ...(n.wid ? { workoutId: n.wid } : {}) }));
    },
    markSeen: (trainer, memberId) => log.notesSeen(memberId, trainer.id)
  };
}
