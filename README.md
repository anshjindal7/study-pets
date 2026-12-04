# StudyPup

Two pixel dogs, Cooper (corgi) and Casper (golden retriever), live along the bottom of your Mac screen. Studying feeds them. Skip studying and they get hungry and sad.

## Build and run

```bash
./build.sh
open build/StudyPup.app
```

The app lives in the menu bar (🐾 and the food %). It has no Dock icon. To quit, use the menu bar item or right-click a dog.

## How it works

- **Food:** about 4% drains each hour (full to empty in roughly a day). Every minute you study adds food. Meeting your daily goal fills them up.
- **Study sessions:** start one from the menu bar (25, 50 or 90 minutes, or no timer). The dogs sit with you, one with a book and one with glasses.
  - If you're idle for 2 minutes, the session pauses and they ask "you there? 👀".
  - If a distracting app is in front, they complain and the session doesn't count. You can edit the app list in the menu.
  - Finishing a session feeds them, and they eat.
- **Daily goal and streak:** meet your goal on consecutive days to build a streak.
- **Their own life:** they wander, do zoomies, sit (facing left, right or you), sniff, dig, bark, play bow, drink, eat, fetch a ball, rest and nap. Together they say hi, play tug of war, chase each other and nap side by side. Tired dogs nap, and hungry dogs mope and play less.
- **Petting:** click a dog. It turns to face you with hearts.
- **Moving them:** press and drag a dog to carry it somewhere else, for example off a button you need. It drops where you let go and stays near that spot for 150 seconds (2½ minutes), then goes back to roaming.
- **Hiding:** use "Hide dogs" or "Hide for 30 min / 1 hour" in the menu bar, or press ⌃⌥P from any app. The menu bar shows 💤 while they're hidden.
- **Sleeping:** they walk to the nearest side of the screen to sleep, and nap there together. From 10 pm to 6 am they sleep side by side at one edge all night. They wake up for a pet or a study session, then go back to bed. There are no nags at night. They say good morning at 6.
- **Distracting apps outside a session:** if one stays in front for about 8 seconds, they nudge you (at most every 3 minutes). It doesn't cost food.
- **Happiness:** it drops about 2.5% an hour, plus 3% more when food is under 30%, and 3% more again when food is empty. It goes up by 0.5% per study minute, 3% per pet (at most once every 4 seconds), 8% when you finish a timed session, and 15% when you meet the daily goal. Under 35%, they rest and mope more, play less and ask for attention. Over 75%, they play more.
- **Away:** if you leave the computer for 5 minutes, they greet you when you come back.

Progress is saved to `~/Library/Application Support/StudyPup/state.json`.

## Files

| Path | What it is |
|---|---|
| `web/pixel-dogs.js` | The dog art. Every pose is drawn from shapes at 48×36 pixels, then shaded and outlined. |
| `web/scene.js` | Their behaviour: what each dog decides to do, and the things they do together. |
| `web/app.html` | The page the Mac app shows, and its bridge to Swift. |
| `mac/main.swift` | The native app: transparent strip, study tracking, menu bar, clicks and saving. |
| `design/playground.html` | Open in a browser to watch the dogs and every pose (`dist/playground.html` is a single-file copy). |
| `tools/` | Headless simulation test, contact-sheet renderer and playground bundler. |

## Checks

```bash
node tools/sim-test.js
```

```bash
node tools/bundle-playground.js
```

To check what the real app draws without Screen Recording permission, run it with the debug hook. It saves a PNG of the dog strip, writes the dogs' state next to it, then quits:

```bash
STUDYPUP_SNAPSHOT=/tmp/pup.png ./build/StudyPup.app/Contents/MacOS/StudyPup
```
