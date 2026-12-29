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

## iPhone app with widgets (test version)

Folder `ios/`, on the branch `iphone-app`. The website above does not change. The same app is packed into a real iPhone app that adds:

- a Home Screen widget with the next workout and the week
- a Lock Screen card to log the whole workout: weight, reps, Done, Undo, rest clock, Finish

It needs a Mac with Xcode, and an iPhone with iOS 17 or later. The fast buttons on the card need iOS 26. It has no server and no account, like the website. Health access is only used to stay awake during a workout; nothing is read from or saved in Health.

```bash
npm run ios:test      # rules shared by the app and its widgets
npm run ios:build     # build for the simulator
npm run ios:install   # build and put it on your iPhone, with the Apple account in Xcode
```

| Where | What |
| --- | --- |
| `src/native.ts` | The link between the web app and the iPhone app |
| `ios/Shared/Core.swift` | The workout rules, tested in `ios/Tests/` |
| `ios/Shared/Shared.swift` | Storage, buttons, and drawing the card |
| `ios/Widget/Widgets.swift` | How the widgets and the card look |
| `ios/App/Awake.swift` | Keeps the app awake so that taps are fast |

Why it is built this way, and what did not work, is in `NOTES.md` under "iPhone app with widgets".

Exercise GIFs are linked from exercisedb.dev. They are not stored in this repo and not saved offline.
