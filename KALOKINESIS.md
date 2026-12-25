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

## Working on it

- Fork-only code is marked with a `Kalokinesis fork:` comment. Search for it before a merge.
- The brand and the own-media switch are build settings (`VITE_BRAND`, `VITE_OWN_MEDIA`, `VITE_REPO`
  in `frontend/.env.production`). Tests and `npm run dev` do not read that file, so upstream's
  test suite runs against upstream behaviour.
- Upstream's checks that need `catalogue/media/` (`scripts/catalogue/check-media.mjs` and the
  media part of `build.mjs --check`) cannot pass here; that is expected.
- Taking a new upstream release: merge the release tag, and remove `catalogue/media/still` and
  `catalogue/media/clip` again if the merge brings files back.
- Images are built by `.github/workflows/docker-publish.yml` as `ghcr.io/fit-coach/opengym-*`.
