/* Kalokinesis fork: a member writes to their trainer about an exercise. Unlike a note, which stays
 * the member's own, a comment is meant for the trainer: it is kept in the member's sharing record
 * (share/<uid>.json, so export and account deletion carry it) and sent to every trainer they are
 * connected to right now.
 *
 * A trainer who is an admin gets it as an email, in full (mail.js, one address for the server).
 * Another trainer, or an email that could not go out, gets a push that says who wrote but not what:
 * a lock screen is not the place for it. A failed email is tried again for three days. */
const DAY = 86400000;
const line = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]+/g, ' ').trim().slice(0, n) : '');
const words = (v, n) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f‪-‮⁦-⁩]/g, '').trim().slice(0, n) : '');

const COPY = {
  en: { locale: 'en-GB', subject: '{0}: comment on {1}', plain: '{0}: comment on a workout', head: '{0} wrote a comment', day: 'Day', plan: 'Plan', workout: 'Workout', ex: 'Exercise', sets: 'Sets so far', push: '{0} wrote a comment', pushBody: 'Open the app to read it.' },
  pl: { locale: 'pl-PL', subject: '{0}: komentarz do ćwiczenia {1}', plain: '{0}: komentarz do treningu', head: '{0} – komentarz do ćwiczenia', day: 'Dzień', plan: 'Plan', workout: 'Trening', ex: 'Ćwiczenie', sets: 'Serie do tej pory', push: '{0}: nowy komentarz', pushBody: 'Otwórz aplikację, żeby przeczytać.' }
};
const copyOf = lang => COPY[String(lang || '').split('-')[0]] || COPY.en;
const fill = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');

export function commentMail(lang, name, c, link) {
  const T = copyOf(lang);
  const day = c.d ? new Intl.DateTimeFormat(T.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(c.d + 'T12:00:00Z')) : '';
  const row = (k, v) => (v ? `${k}: ${v}` : null);
  return {
    subject: c.exName ? fill(T.subject, name, c.exName) : fill(T.plain, name),
    text: [fill(T.head, name), '', row(T.day, [day, c.time].filter(Boolean).join(', ')), row(T.plan, c.plan), row(T.workout, c.workout), row(T.ex, c.exName), row(T.sets, c.sets),
      '', c.text, '', link || null].filter(x => x !== null).join('\n')
  };
}

export function createClientComments({ org, perms, log, mail, userById, isAdmin, langOf = () => 'en', sendPush = () => {}, now = Date.now, linkFor = () => '' }) {
  const busy = new Set(); // comment ids whose email is on its way
  const trainersOf = memberId => [...new Set(org.get().grants.filter(g => g.kind === 'trainer' && g.memberId === memberId && g.status === 'active').map(g => g.granteeId))]
    .map(userById).filter(u => u && !u.disabled && perms.can(u, 'view', { memberId }, 'workouts').ok);
  const push = (uid, member) => {
    const T = copyOf(langOf(uid));
    try { Promise.resolve(sendPush(uid, { title: fill(T.push, member.name), body: T.pushBody, tag: 'client-comment-' + member.id, url: '#/trainer/m/' + encodeURIComponent(member.id) })).catch(e => console.error('comment push', e.message)); }
    catch (e) { console.error('comment push', e.message); }
  };
  async function email(member, c) {
    if (busy.has(c.id)) return false;
    busy.add(c.id);
    try {
      const reader = c.to.map(userById).find(u => u && isAdmin(u));
      await mail.send(commentMail(langOf(reader?.id), member.name, c, linkFor(member.id)));
      log.markComment(member.id, c.id, { mail: 'sent' });
      return true;
    } catch (e) { console.error('comment mail', e.message); return false; }
    finally { busy.delete(c.id); }
  }

  return {
    add(member, body) {
      const id = typeof body?.id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.id) ? body.id : null;
      const text = words(body?.text, 2000);
      if (!id || !text) return { status: 400, body: { error: 'nothing to send', code: 'empty' } };
      // The app sends it again when it did not hear back: one comment, one email.
      if (log.comments(member.id).some(c => c.id === id)) return { status: 200, body: { ok: true } };
      const to = trainersOf(member.id);
      if (!to.length) return { status: 409, body: { error: 'not connected to a trainer', code: 'no-trainer' } };
      const byMail = to.some(isAdmin) && mail.ready();
      const c = { id, at: now(), to: to.map(u => u.id), d: /^\d{4}-\d{2}-\d{2}$/.test(body.d || '') && !Number.isNaN(Date.parse(body.d)) ? body.d : '', time: /^\d{2}:\d{2}$/.test(body.time || '') ? body.time : '',
        workoutId: line(body.workoutId, 80), ex: line(body.ex, 80), exName: line(body.exName, 120), workout: line(body.workout, 80), plan: line(body.plan, 80), sets: line(body.sets, 300), text,
        mail: byMail ? 'wait' : 'off' };
      log.addComment(member.id, c);
      for (const u of to) if (!(byMail && isAdmin(u))) push(u.id, member);
      if (byMail) email(member, c).then(ok => { if (!ok) for (const u of to) if (isAdmin(u)) push(u.id, member); });
      return { status: 200, body: { ok: true } };
    },
    own: memberId => log.comments(memberId).map(({ id, at, d, time, ex, exName, workout, text }) => ({ id, at, d, time, ex, exName, workout, text })),
    /** What a member wrote to this trainer, newest first; `isNew` until they open the member. */
    forTrainer(trainer, memberId) {
      const seen = log.commentsSeen(memberId, trainer.id);
      if (!trainersOf(memberId).some(u => u.id === trainer.id)) return [];
      return log.comments(memberId).filter(c => c.to.includes(trainer.id)).slice(-100).reverse()
        .map(({ id, at, d, time, workoutId, ex, exName, workout, plan, sets, text }) => ({ id, at, d, time, workoutId, ex, exName, workout, plan, sets, text, isNew: at > seen }));
    },
    /** Emails that did not go out yet, oldest first; stops at the first one that fails again. */
    async retry() {
      if (!mail.ready()) return;
      for (const memberId of new Set(org.get().grants.filter(g => g.kind === 'trainer' && g.status === 'active').map(g => g.memberId))) {
        const member = userById(memberId);
        if (!member) continue;
        for (const c of log.comments(memberId)) if (c.mail === 'wait' && c.at > now() - 3 * DAY && !(await email(member, c))) return;
      }
    }
  };
}
