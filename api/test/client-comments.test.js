/* Kalokinesis fork: a member's comment for their trainer (trainers/client-comments.js) and the
   email it goes out as (trainers/mail.js), against a fake mail server. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createShareLog } from '../share-log.js';
import { createClientComments, commentMail } from '../trainers/client-comments.js';
import { createMailer, headerText, message, readMailConfig, smtpSend } from '../trainers/mail.js';

const users = { t: { id: 't', name: 'Tadeusz', admin: true }, o: { id: 'o', name: 'Other' }, k: { id: 'k', name: 'Tester W' } };
const comment = { id: 'abcdefgh1', text: 'Ciągnęło mnie\npod kolanem', d: '2026-12-27', time: '10:23', workoutId: 'w1', ex: 'rdl', exName: 'RDL', workout: 'Trening A', plan: 'Etap 2', sets: '60 kg × 8' };
const tick = () => new Promise(r => setTimeout(r, 5));

function setup(t, { trainers = ['t'], ready = true, works = () => true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-com-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const h = { mails: [], pushes: [], log: createShareLog({ dir }), ok: true };
  h.c = createClientComments({
    org: { get: () => ({ grants: trainers.map(g => ({ kind: 'trainer', memberId: 'k', granteeId: g, status: 'active' })) }) },
    perms: { can: () => ({ ok: works() }) }, log: h.log, userById: id => users[id], isAdmin: u => !!u?.admin, langOf: () => 'pl',
    sendPush: (uid, p) => { h.pushes.push([uid, p]); }, mail: { ready: () => ready, send: async m => { if (!h.ok) throw new Error('down'); h.mails.push(m); } }
  });
  return h;
}

test('a comment goes to the trainer as one email with everything in it', async t => {
  const h = setup(t);
  assert.equal(h.c.add(users.k, comment).status, 200);
  assert.equal(h.c.add(users.k, comment).status, 200, 'sent twice, kept once');
  await tick();
  assert.equal(h.mails.length, 1);
  assert.equal(h.mails[0].subject, 'Tester W: komentarz do ćwiczenia RDL');
  for (const s of ['niedziela, 27 grudnia 2026, 10:23', 'Plan: Etap 2', 'Trening: Trening A', 'Ćwiczenie: RDL', '60 kg × 8', 'Ciągnęło mnie\npod kolanem']) assert.ok(h.mails[0].text.includes(s), s);
  assert.equal(h.pushes.length, 0);
  assert.equal(h.c.forTrainer(users.t, 'k')[0].isNew, true);
  h.log.seeComments('k', 't');
  assert.equal(h.c.forTrainer(users.t, 'k')[0].isNew, false);
  await h.c.retry();
  assert.equal(h.mails.length, 1);
});

test('no mail: a push without the words, and the email goes out later', async t => {
  const h = setup(t);
  h.ok = false;
  h.c.add(users.k, comment);
  await tick();
  assert.equal(h.pushes.length, 1);
  assert.ok(!JSON.stringify(h.pushes).includes('kolanem'));
  h.ok = true;
  await h.c.retry();
  assert.equal(h.mails.length, 1);
});

test('a trainer who is not an admin never triggers the email', async t => {
  const h = setup(t, { trainers: ['o'] });
  h.c.add(users.k, comment);
  await tick();
  assert.deepEqual([h.mails.length, h.pushes.map(p => p[0])], [0, ['o']]);
  assert.deepEqual(h.c.forTrainer(users.t, 'k'), []);
});

test('refused: nobody to write to, nothing written, a bad id', t => {
  assert.equal(setup(t, { trainers: [] }).c.add(users.k, comment).body.code, 'no-trainer');
  assert.equal(setup(t, { works: () => false }).c.add(users.k, comment).status, 409);
  assert.equal(setup(t).c.add(users.k, { ...comment, text: ' \n' }).status, 400);
  assert.equal(setup(t).c.add(users.k, { ...comment, id: '../x' }).status, 400);
});

test('headers: no line breaks get in, long Polish subjects decode whole', () => {
  assert.equal(headerText('a\r\nBcc: x@y.z'), 'a Bcc: x@y.z');
  const s = 'Tester W: komentarz do ćwiczenia bułgarski przysiad z hantlami i długą nazwą';
  const words = headerText(s).split('\r\n ');
  assert.ok(words.every(w => w.length <= 75));
  assert.equal(words.map(w => Buffer.from(w.slice(10, -2), 'base64').toString()).join(''), s);
  assert.ok(!/^\.$/m.test(message({ from: 'a@b.pl', to: 'c@d.pl', fromName: 'K', subject: 's', text: '.\n.' })));
  assert.ok(commentMail('en', 'Ann', { ...comment, exName: '' }).subject.startsWith('Ann'));
});

async function fakeSmtp(t, { auth = '235 ok' } = {}) {
  const got = [];
  const srv = net.createServer(s => {
    let data = false, buf = '';
    s.write('220 hi\r\n');
    s.on('error', () => {});
    s.on('data', d => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\r\n')) >= 0) {
        const l = buf.slice(0, nl); buf = buf.slice(nl + 2); got.push(l);
        if (data) { if (l === '.') { data = false; s.write('250 queued\r\n'); } continue; }
        if (l.startsWith('EHLO')) s.write('250-me\r\n250 AUTH PLAIN\r\n');
        else if (l.startsWith('AUTH')) s.write(auth + '\r\n');
        else if (l === 'DATA') { data = true; s.write('354 go\r\n'); }
        else s.write('250 ok\r\n');
      }
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  return { got, connect: () => net.connect(srv.address().port, '127.0.0.1') };
}

test('the SMTP exchange, and a refused password told without the password', async t => {
  const cfg = { host: 'x', port: 465, user: 'a@b.pl', pass: 'sekret', to: 'c@d.pl' };
  const s = await fakeSmtp(t);
  await smtpSend(cfg, message({ from: cfg.user, to: cfg.to, fromName: 'K', subject: 'Zażółć', text: 'gęślą' }), s);
  assert.ok(s.got.includes('RCPT TO:<c@d.pl>'));
  assert.ok(s.got.includes(Buffer.from('gęślą').toString('base64')));
  const bad = await fakeSmtp(t, { auth: '535 bad credentials' });
  await assert.rejects(smtpSend(cfg, 'x\r\n', bad), e => /535/.test(e.message) && !e.message.includes('sekret'));
});

test('settings: read for each message, half-filled ones count as none', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-mail-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'mail.json'), sent = [];
  const m = createMailer({ file, send: async (c, b) => { sent.push(c.to); } });
  assert.equal(m.ready(), false);
  await assert.rejects(m.send({ subject: 'a', text: 'b' }));
  fs.writeFileSync(file, JSON.stringify({ host: 'smtp.gmail.com', user: 'a@b.pl', pass: 'x', to: 'c@d.pl' }));
  await m.send({ subject: 'a', text: 'b' });
  assert.deepEqual(sent, ['c@d.pl']);
  fs.writeFileSync(file, JSON.stringify({ host: 'smtp.gmail.com', user: 'a@b.pl\r\nX', pass: 'x', to: 'c@d.pl' }));
  assert.equal(readMailConfig(file), null);
});
