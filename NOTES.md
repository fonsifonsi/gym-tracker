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

## Known limits
- Data in Safari and data in the installed app are separate. Install first, then log. Otherwise export in Safari and import in the app.
- GIFs need internet. Offline you see a small dumbbell picture instead.
- The GIFs come from exercisedb.dev. If they take them down, the app keeps working without pictures.
- Checked in the iPhone Simulator (iPhone 18 Pro, iOS 27.3): install, icon, notch area, time picker, number keyboard, share sheet, Save to Files, import, and a workout coming back after the app is closed.
- A simulator cannot show these, so they still need a real iPhone: hearing the beep (also with silent mode on) and the screen staying on.

## Not built
Automatic body levels, stronger/weaker colors on the figure, supersets, warm-up sets, plate calculator, rest alerts on a locked phone, kilograms.
