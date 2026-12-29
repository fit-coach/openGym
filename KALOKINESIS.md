# Kalokinesis: what this fork changes

This repository is a fork of [openGym](https://github.com/DuarteSantos8/openGym) (AGPL-3.0-or-later),
run as the training app of Kalokinesis (treningmedyczny.pl). It is a modified version; this file
lists the modifications and when they were made, as the licence asks. Everything not listed here
is openGym as upstream ships it.

The fork is kept thin on purpose: upstream releases every two or three weeks, and every line
changed here is a line to merge again.

## Changes

| Date | Change | Where |
|---|---|---|
| 2026-12-25 | The app names itself "Kalokinesis" and shows the Kalokinesis mark (login, boot screen, Home Screen icon, notification badge). Set by `frontend/.env.production`; without it the code behaves as upstream. | `frontend/src/lib/brand.ts`, `lib/i18n-core.ts` (`t()`), `components/BrandLogo.jsx`, `index.html`, `public/manifest.json`, `public/*.png` |
| 2026-12-25 | openGym's licensed exercise stills and animations (Gym visual) are removed from the tree and from the web image. The exercise text and ids stay. | `catalogue/media/` |
| 2026-12-25 | The server shows its own exercise recordings instead, from a folder mounted over `exercise-media/` and listed in `exercise-media/index.json`. They are not part of this repository. | `frontend/src/lib/own-media.ts`, `lib/exercises.ts`, `public/sw.js`, `catalogue/media/README.md` |
| 2026-12-25 | The "brand" accent (a new profile's colour, the first swatch in Settings) is the Kalokinesis burgundy, in a lighter step on the dark theme so it can be read. The status green stays green. | `frontend/src/kalokinesis.css`, `main.jsx`, `lib/format.ts`, `index.html` (`data-brand`) |
| 2026-12-25 | Upstream's demo-site and iPhone workflows do not run here. | `.github/workflows/pages.yml`, `ios.yml` |
| 2026-12-25 | "Source code" in Settings points at this fork. | `frontend/src/lib/demo.js`, `views/Settings.jsx` |
| 2026-12-26 | 156 exercises of our own, with ids 90001 to 90156 and Polish names. They are shown by their recording or animation and have no description or steps yet (`textSource: "kalokinesis"`). | `catalogue/exercises/90*.json`, `scripts/catalogue/validate.mjs` |
| 2026-12-26 | The Polish names of eleven catalogue exercises are changed (listed in `catalogue/kalokinesis.json`), and the fork's own names that carry an acronym are added. | `catalogue/i18n/pl.json` |
| 2026-12-26 | Upstream's translation tests leave the fork's own exercises and renamed Polish names out. | `scripts/catalogue/fork-own.mjs`, `i18n-parity.test.mjs`, `frontend/src/lib/exercise-names.test.js`, `i18n-ja.test.js` |
| 2026-12-26 | `exercise-media/` is served to signed-in people only (guests see no pictures). The video of "glute bridge walk" belongs to 3561, "glute bridge march". | `api/server.js` (`/api/media-gate`), `web/nginx.conf.template`, `lib/own-media.ts`, `store/useStore.js` |
| 2026-12-26 | Polish descriptions and steps for every catalogue exercise that has English text (machine translated). | `catalogue/i18n/pl.json` and the generated packs |
| 2026-12-26 | Clients (signed in, neither trainer nor admin) get short screens: a few settings with the rest behind "All settings", and a trainer page with the switches and the sharing log behind "Details". Nothing is removed. | `frontend/src/lib/client-view.ts`, `views/Settings.jsx`, `views/MyTrainer.jsx` |
| 2026-12-27 | Tapping a notification opens the screen it is about; upstream only brings the app forward. | `frontend/public/sw.js`, `frontend/src/lib/push-open.ts`, `main.jsx` |
| 2026-12-27 | A client can write a comment for their trainer on an exercise, from a row between "Add exercise" and the session note; notes stay private, as upstream. The comment goes out at once (kept on the phone while offline) and reaches a trainer who is an admin as an email (`data/mail.json`, no new dependency), others and a failed email as a push without its words. It is in the trainer's view of the member and in the member's sharing export. | `api/trainers/client-comments.js`, `api/trainers/mail.js`, `api/share-log.js`, `api/server.js`, `api/trainers/dashboard-routes.js`, `frontend/src/lib/trainer-comments.ts`, `components/TrainerComment.jsx`, `components/TrainerMember.jsx` |
| 2026-12-27 | Upstream's media checks and routines-site build and tests do not run here: the exercise media are not in this tree. | `.github/workflows/test.yml` |
| 2026-12-27 | Whoever signs up with an invite code made by a trainer is connected to that trainer at once, with the right to change plans and to see workouts, weight, measurements and progress photos; notes stay off, and no in-app consent is recorded (it is signed on paper). `INVITE_CONNECTS=0` turns it off. | `api/server.js`, `api/trainers/org-store.js`, `lib/sharing-api.js` |
| 2026-12-27 | Polish is the language of whoever has not picked one (upstream's `DEFAULT_LANG`, set in the image; `.env` still wins), also for what the server sends. | `api/Dockerfile`, `api/server.js` |

## Working on it

- Fork-only code is marked with a `Kalokinesis fork:` comment. Search for it before a merge.
- The brand and the own-media switch are build settings (`VITE_BRAND`, `VITE_OWN_MEDIA`, `VITE_REPO`
  in `frontend/.env.production`). Tests and `npm run dev` do not read that file, so upstream's
  test suite runs against upstream behaviour.
- Upstream's checks that need `catalogue/media/` (`scripts/catalogue/check-media.mjs` and the
  media part of `build.mjs --check`) cannot pass here; that is expected.
- Taking a new upstream release: merge the release tag, and remove `catalogue/media/still` and
  `catalogue/media/clip` again if the merge brings files back.
- Our own exercises take ids from 90001. An id is never changed or reused, as in upstream's
  catalogue; a new exercise takes the next free number. After editing `catalogue/`, run
  `node scripts/catalogue/build.mjs`.
- Images are built by `.github/workflows/docker-publish.yml` as `ghcr.io/fit-coach/opengym-*`.
