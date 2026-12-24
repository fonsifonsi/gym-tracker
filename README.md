# Gym Tracker

A personal gym tracker for iPhone. It installs from Safari, works offline, and keeps all data on the phone. No accounts, no server, no tracking.

**Install:** open the site in Safari, tap Share (in newer versions it is in the menu next to the address), then Add to Home Screen (it may be under View More).

## Work on it

```bash
npm install
npm run dev          # local version
npm test             # logic and database tests
npm run build        # type check, then build into dist/
npx playwright test --project=chromium --project=webkit   # full flow in a browser
npm run check:gifs   # are all exercise GIF links alive?
```

Every push to `main` is tested, built and put online by `.github/workflows/deploy.yml`.

| Where | What |
| --- | --- |
| `src/config.ts` | All numbers you may want to tune |
| `src/data/library.txt` | The exercise list, one per line |
| `src/data/sample.ts` | The sample Push/Pull/Legs split |
| `src/logic/` | Rules as small tested functions |
| `src/styles/tokens.css` | Colors, type, spacing, motion |
| `NOTES.md` | Decisions and known limits |

Exercise GIFs are linked from exercisedb.dev. They are not stored in this repo and not saved offline.
