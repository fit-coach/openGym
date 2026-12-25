# Exercise media (Kalokinesis fork)

This fork ships **none** of openGym's licensed exercise stills and animations (Gym visual). They
were removed from the tree on 2026-12-25; the exercise text in `catalogue/exercises/` is openGym's
own and stays.

The server shows its own recordings instead. They are **not in this repository**: they live in a
folder on the server that is mounted over `/usr/share/nginx/html/exercise-media/` in the `web`
container:

```
exercise-media/
  index.json        which exercise has what (see frontend/src/lib/own-media.ts)
  still/<file>      a picture per exercise (lists, thumbnails)
  clip/<file>       a short muted loop per exercise (mp4)
```

`index.json` here is the empty list the image falls back to when nothing is mounted.
Never add openGym's media back, and never commit the server's own recordings.
