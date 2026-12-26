/* Kalokinesis fork: a member's new note is news to their trainer (trainers/client-notes.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClientNotes, notesIn, clientNotePush } from '../trainers/client-notes.js';
import { createShareLog } from '../share-log.js';
import { project } from '../trainers/projections.js';

const T0 = Date.parse('2026-12-26T18:00:00Z');
const doc = (entryNote, extra = {}) => ({ workouts: [{ id: 'w1', d: '2026-12-26', name: 'Trening A', entries: [{ id: '0043', sets: [{ w: 60, r: 5, done: true }], ...(entryNote ? { note: entryNote } : {}) }] }], ...extra });

function setup(t, levels = { workouts: 'view', notes: 'view' }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-notes-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let clock = T0;
  const now = () => clock;
  const users = { m: { id: 'm', name: 'Lea' }, tr: { id: 'tr', name: 'Tadeusz' } };
  const sent = [];
  const log = createShareLog({ dir, now });
  const n = createClientNotes({
    log, now, userById: id => users[id] || null, langOf: () => 'pl', sendPush: (uid, p) => { sent.push([uid, p]); },
    org: { get: () => ({ grants: [{ kind: 'trainer', memberId: 'm', granteeId: 'tr', status: 'active' }] }) },
    perms: { can: (u, a, s, c) => ({ ok: !!levels[c] && levels[c] !== 'off' }) }
  });
  return { n, sent, log, dir, levels, tr: users.tr, tick: ms => { clock += ms; } };
}

test('a new note rings once, flags the member, and is seen once opened', t => {
  const { n, sent, tr, tick, dir } = setup(t);
  n.onSave('m', doc(), doc('bolało kolano'));
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'tr');
  assert.equal(sent[0][1].title, 'Lea: nowa notatka');
  assert.equal(sent[0][1].url, '#/trainer/m/m');
  assert.ok(!JSON.stringify(sent[0][1]).includes('kolano'), 'the note itself is not in the push');
  assert.ok(!fs.readFileSync(path.join(dir, 'm.json'), 'utf8').includes('kolano'), 'nor in the sharing file');
  assert.deepEqual(n.unseen(tr, 'm', doc('bolało kolano')), [{ d: '2026-12-26', workoutId: 'w1' }]);
  // Saved again without a change, and reworded a minute later: no second ring, still new.
  n.onSave('m', doc('bolało kolano'), doc('bolało kolano'));
  tick(60000);
  n.onSave('m', doc('bolało kolano'), doc('bolało lewe kolano'));
  assert.equal(sent.length, 1);
  assert.equal(n.unseen(tr, 'm', doc('bolało lewe kolano')).length, 1, 'the old wording no longer counts');
  tick(1000);
  n.markSeen(tr, 'm');
  assert.deepEqual(n.unseen(tr, 'm', doc('bolało lewe kolano')), []);
});

test('set, workout and day notes count; a deleted one stops counting', t => {
  const { n, tr } = setup(t);
  const S = doc('', { dayNotes: { '2026-12-26': { text: 'chory' } } });
  S.workouts[0].note = 'ciężko'; S.workouts[0].entries[0].sets[0].note = 'puścił chwyt';
  assert.equal(notesIn(S).size, 3);
  n.onSave('m', doc(), S);
  assert.equal(n.unseen(tr, 'm', S).length, 3);
  assert.equal(n.unseen(tr, 'm', doc()).length, 0);
  assert.equal(project(S, { workouts: 'view', notes: 'view' }, { today: '2026-12-26' }).workouts.list[0].entries[0].sets[0].note, 'puścił chwyt');
  assert.equal(project(S, { workouts: 'view', notes: 'off' }, { today: '2026-12-26' }).workouts.list[0].entries[0].sets[0].note, undefined);
});

test('nothing without the notes category, on a first sync, or for an old workout', t => {
  const a = setup(t, { workouts: 'view', notes: 'off' });
  a.n.onSave('m', doc(), doc('x'));
  assert.equal(a.sent.length, 0);
  assert.deepEqual(a.n.unseen(a.tr, 'm', doc('x')), []);
  const b = setup(t);
  b.n.onSave('m', null, doc('x'));
  const old = doc('x'); old.workouts[0].d = '2026-10-01';
  b.n.onSave('m', { workouts: [] }, old);
  assert.equal(b.sent.length, 0);
  // Turned off after the note came: the flag goes with the grant.
  const c = setup(t);
  c.n.onSave('m', doc(), doc('x'));
  c.levels.notes = 'off';
  assert.deepEqual(c.n.unseen(c.tr, 'm', doc('x')), []);
});

test('the push speaks the trainer\'s language, English otherwise', () => {
  assert.equal(clientNotePush('pl', { id: 'm', name: 'Lea' }, { wid: 'w', name: 'A' }).body, 'Trening: A');
  assert.equal(clientNotePush('de', { id: 'm', name: 'Lea' }, { d: '2026-12-26' }).title, 'Lea left a note');
});
