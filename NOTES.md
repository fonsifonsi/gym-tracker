# Notes

## Decisions I made while you were away

### Rotation and days
- After a workout, the next one is the routine that follows it in the list. If you pick a different routine, the rotation continues from the one you picked.
- Repeating an old workout uses that workout's own numbers and also moves the rotation on.
- "Fixed days" is a switch for the whole plan, not per routine.
- Today is never red, because the day is not over. Days before your first workout are never red.
- When you change the schedule, past days keep the color they had under the old schedule.
- A workout belongs to the day it started.

### Workout
- Numbers are filled in from the last time you did that exercise, in any routine. The first time, only the target reps are filled in. The app never suggests a weight.
- Tapping a weight shows -5, -2.5, +2.5 and +5 buttons.
- Checking a set starts a 90 second rest. You can change the time or turn this off in More (the gear on Today).
- Tap a set's number to mark it as a drop set (D) or to failure (F). No rest starts before a drop set. Drop sets come back next time with their numbers, failure marks do not.
- A drop set is only compared with a drop set, and counts as half a set for muscles and fatigue.
- The beep only works while the app is open on screen. The screen stays on during a workout (can be turned off).
- Finishing saves only checked sets. One Finish button, at the bottom of the workout (none in the top bar).
- An unfinished workout opens again by itself for 6 hours. After that it waits on Today, and if you finish it then, it ends at your last checked set.
- Swapping an exercise keeps the sets you already checked.
- Finished workouts can be edited and deleted.

### Look
- Green and red appear only in the calendar and on the Fatigue figure (your palette). So delete buttons are not red, and "up" arrows are blue.
- The app is called "Gym Tracker", and "Gym" under the icon.

### Exercises
- 150 exercises. Side delts are their own muscle, the 18th, added in 1.1. On the figure they are the outer part of each shoulder, front and back. Lateral raises and upright rows train them fully, overhead presses count half. Old workouts are counted the new way too. Exercises you made yourself keep the muscles you picked.
- For set counts, a main muscle gets a full set and a helping muscle gets half.
- Some dataset names were wrong. I looked at frames of all 150 GIFs and picked others or renamed where needed. The bodyweight Plank GIF shows a plate on the back; I found no better one.

### Sleep and backup
- Quality is optional. Skipping a night leaves it blank, and it does not count in the average.
- The 7-day average uses only logged nights.
- Importing a backup replaces everything in the app, after asking.
- Export opens the iPhone share sheet, where you can pick Save to Files.
- Only pounds for now. The setting is shown but has one choice.

### Body tab
- It shows sets of the last 7 days against a weekly target, or fatigue from the last 3 days. Targets start as my guesses, and you can set your own with the Targets button (1 to 40 sets). Fatigue strength is my guess (`src/config.ts`).
- In dark mode the figure colors are brighter than in your handoff, because the darkest ones were hard to see. Light mode uses your colors.
- Size is set by hand from 1 to 10. Everything starts at 6, your figure.
- "Compare with start" is not built.

### Progress
- Strength is an estimate of the most you could lift once: weight × (1 + reps ÷ 30), from the best set of each workout. Sets above 15 reps are left out.
- Bodyweight moves show most reps, or the heaviest added weight if most of your workouts with it had some. Timed moves show the longest time. Lifts you mostly do above 15 reps show the heaviest weight.
- Charts show every workout, without smoothing. The change next to a lift is simply first against latest in the last 8 weeks.
- A new best needs an earlier workout to beat. The first time with an exercise does not count.
- Weeks run Sunday to Saturday. The recap card shows from Sunday until you open or dismiss it, and only if you trained that week.
- Sleep and lifting compares each lift with your own last 3 times doing it. It needs 4 workouts after good nights and 4 after other nights. Differences under 1% are called "no clear difference".

### iPhone app with widgets (test version, folder `ios/`)
- The web app is packed inside a real iPhone app. The code is shared; `src/native.ts` only runs in there. The website stays as it is.
- The running workout lives in the iPhone's Keychain, where the app and the widgets both read it. A shared folder (App Group) did not work with a free Apple account from the command line. The app always takes over what was logged outside before it saves its own state, and a finished workout is only let go of once it is stored.
- Next up widget: small and wide, plus a small one for the Lock Screen. Start works with the app closed.
- Lock Screen card: weight and reps, Done, Undo, rest clock, Skip rest, Finish workout after the last set. A second tap on Done within 1.5 seconds is ignored.
- The clock and the next set share one card, because iOS does not always redraw it when the rest ends.
- On the card, the next set takes over the weight you just used if it had none.
- The whole workout can be logged on the Home Screen widget or on the Lock Screen card. Two kinds of buttons do the same: `CardTap` runs in the app and works while the app sleeps, but iOS needs a second or more to wake it; `CardTapHere` runs inside the widget and takes about 0.3 seconds. The second kind is used while the app is awake, because only the app can draw the card again.
- `App/Awake.swift` keeps the app awake during a workout with a HealthKit workout session (iOS 26 and later). iOS only lets it begin while the app is on screen, so Start on the widget opens the app. It saves nothing in Health and ends with the workout or 60 minutes after the last tap (`Tune` in `Shared/Core.swift`). Silent audio does not work: a real iPhone refuses card updates from an app that plays audio, the simulator does not.
- iOS drops a tap when it redraws the card under the finger. Every tap is drawn at once, so with more than about 5 taps a second one can get lost. The number on the card is always the one that is logged. Waiting for the thumb to rest was tried: it lost nothing, but the numbers jumped.
- The digits of weight and reps roll for 0.15 seconds (`Tune.roll`, `Roll` in `Widgets.swift`); nothing else on the card is animated, because iOS ignores taps on what moves. Every digit is a text of its own and a change in length switches at once. Otherwise a wrong number shows on the way: 85 between 75 and 80, or 19 between 10 and 9. With it, taps count and draw as fast as without.
- Keep the card light: SF Symbols and a Dynamic Island copy made every redraw about seven times slower. Its icons are drawn by hand (`Glyph`).
- A workout session that iOS hands back after a restart or an update does not keep the app awake. `Awake` ends it and begins a new one.
- Without a session (phone locked at once after Start), the app borrows the seconds iOS gives after a tap or after leaving the screen (`Awake.borrow`). Each loan ends for good; then the slow buttons come back and the card says "Open app for fast buttons".
- iOS can close the app before its last save is on the disk. So `src/native.ts` tells the card "taken over" only after saving, and on start the newer copy wins.
- `ios/renew.sh` renews the app by itself: a scheduled job on the Mac checks every hour and acts when 4 days or less are left, never during a workout. It installs its own copy of the version that `npm run ios:install` put on the phone last. `on`, `off`, `status`, `now`.
- `sh ios/trace.sh` shows the exact times of the last taps on the iPhone.
- iOS fixes the size of Lock Screen widgets. The small one starts the workout; the big card is a Live Activity and only exists during a workout.
- `npm run ios:install` puts it on the iPhone. With a free Apple account it runs for 7 days, then run it again; the data stays.
- `npm run ios:build` builds it for the simulator, `npm run ios:test` tests the shared logic.
- The iPhone app has its own data. Moving over from the website is one backup export and import.

## Known limits
- Data in Safari and data in the installed app are separate. Install first, then log. Otherwise export in Safari and import in the app.
- GIFs need internet. Offline you see a small dumbbell picture instead.
- The GIFs come from exercisedb.dev. If they take them down, the app keeps working without pictures.
- Checked in the iPhone Simulator (iPhone 18 Pro, iOS 27.3): install, icon, notch area, time picker, number keyboard, share sheet, Save to Files, import, and a workout coming back after the app is closed.
- A simulator cannot show these, so they still need a real iPhone: hearing the beep (also with silent mode on) and the screen staying on.

## Not built
Automatic body levels, stronger/weaker colors on the figure, supersets, warm-up sets, plate calculator, rest alerts on a locked phone, kilograms.
