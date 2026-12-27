/* Kalokinesis fork: one plain-text email through a mailbox's own SMTP server, over TLS from the
 * first byte (port 465), with no dependency. The settings are data/mail.json, read for each
 * message, so they can change without a restart:
 *   { "host": "smtp.gmail.com", "port": 465, "user": "me@…", "pass": "app password", "to": "me@…" }
 * Without the file nothing is sent. `node trainers/mail.js setup` writes it. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import tls from 'node:tls';
import { pathToFileURL } from 'node:url';

const ADDRESS = /^[^\s<>"',;:()@]+@[A-Za-z0-9.-]+$/;
export function readMailConfig(file) {
  let c;
  try { c = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  const port = Number(c?.port) || 465;
  if (!c || !/^[A-Za-z0-9.-]+$/.test(c.host || '') || !ADDRESS.test(c.user || '') || !ADDRESS.test(c.to || '') || typeof c.pass !== 'string' || !c.pass) return null;
  return { host: c.host, port, user: c.user, pass: c.pass, to: c.to };
}

// RFC 2047: a header in UTF-8, cut between characters so that no encoded word passes 75.
export function headerText(s) {
  const clean = String(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(clean) && clean.length < 70) return clean;
  const parts = [''];
  for (const ch of clean) {
    if (Buffer.byteLength(parts.at(-1) + ch) > 42) parts.push('');
    parts[parts.length - 1] += ch;
  }
  return parts.map(p => `=?UTF-8?B?${Buffer.from(p).toString('base64')}?=`).join('\r\n ');
}

export function message({ from, to, fromName, subject, text, date = new Date(), id = crypto.randomUUID() }) {
  return [
    `From: ${headerText(fromName)} <${from}>`, `To: <${to}>`, `Subject: ${headerText(subject)}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${id}@${from.split('@')[1]}>`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
    ...(Buffer.from(String(text).replace(/\r?\n/g, '\r\n')).toString('base64').match(/.{1,76}/g) || ['']), ''
  ].join('\r\n');
}

/** The SMTP exchange. Rejects with the server's own words (never with what was sent: the password). */
export function smtpSend(cfg, body, { connect = o => tls.connect(o), timeoutMs = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const sock = connect({ host: cfg.host, port: cfg.port, servername: cfg.host });
    const steps = [
      ['220', 'EHLO kalokinesis'],
      ['250', 'AUTH PLAIN ' + Buffer.from(`\0${cfg.user}\0${cfg.pass}`).toString('base64')],
      ['235', `MAIL FROM:<${cfg.user}>`],
      ['250', `RCPT TO:<${cfg.to}>`],
      ['250', 'DATA'],
      ['354', body + '.'],
      ['250', 'QUIT']
    ];
    let buf = '', at = 0, over = false;
    const end = err => { if (over) return; over = true; clearTimeout(timer); if (err) { sock.destroy(); reject(err); } else { sock.end(); resolve(); } };
    const timer = setTimeout(() => end(new Error('the mail server did not answer in time')), timeoutMs);
    sock.setEncoding('utf8');
    sock.on('error', end);
    sock.on('close', () => end(new Error('the mail server hung up')));
    sock.on('data', d => {
      buf += d;
      let nl;
      while (!over && (nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (/^\d{3}-/.test(line)) continue;
        const [want, say] = steps[at];
        if (!line.startsWith(want)) return end(new Error('mail server: ' + line.slice(0, 200)));
        sock.write(say + '\r\n');
        if (++at === steps.length) end();
      }
    });
  });
}

export function createMailer({ file, send = smtpSend }) {
  return {
    ready: () => !!readMailConfig(file),
    async send({ subject, text, fromName = 'Kalokinesis' }) {
      const cfg = readMailConfig(file);
      if (!cfg) throw new Error('no mail settings');
      await send(cfg, message({ from: cfg.user, to: cfg.to, fromName, subject, text }));
    }
  };
}

// From the server's shell: `node trainers/mail.js setup [smtp host]` asks for the sending account, its
// app password (typed unseen, never an argument, so not in any history) and the address to
// write to, then sends a test message;
// without `setup` it only sends the test.
function ask(question, hidden = false) {
  return new Promise(resolve => {
    const out = new Writable({ write(chunk, _enc, done) { if (!out.mute) process.stdout.write(chunk); done(); } });
    const rl = readline.createInterface({ input: process.stdin, output: out, terminal: true });
    rl.question(question, answer => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer.trim()); });
    out.mute = hidden;
  });
}
async function shell(args) {
  const file = path.join(process.env.DATA_DIR || './data', 'mail.json');
  if (args[0] === 'setup') {
    const user = await ask('Adres konta do wysyłania: ');
    const pass = (await ask('Hasło do aplikacji z tego konta (nie będzie go widać): ', true)).replace(/\s+/g, '');
    const to = await ask('Adres, na który mają przychodzić komentarze: ');
    const tmp = file + '.tmp';
    fs.rmSync(tmp, { force: true });
    fs.writeFileSync(tmp, JSON.stringify({ host: args[1] || 'smtp.gmail.com', port: 465, user, pass, to }), { mode: 0o600 });
    if (!readMailConfig(tmp)) { fs.rmSync(tmp); throw new Error('adres albo hasło wygląda na niepełne, nic nie zapisałem'); }
    fs.renameSync(tmp, file);
  }
  if (!readMailConfig(file)) throw new Error('nie ma ustawień poczty');
  await createMailer({ file }).send({ subject: 'Próba: wiadomości z aplikacji działają', text: 'Tak będą przychodzić komentarze klientów do ćwiczeń.' });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  shell(process.argv.slice(2)).then(() => console.log('=== WYSŁANE, sprawdź skrzynkę ==='), e => { console.log('BŁĄD: ' + e.message); process.exit(1); });
}
