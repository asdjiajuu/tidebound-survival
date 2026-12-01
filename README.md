# tidebound-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/asdjiajuu/tidebound-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/asdjiajuu/tidebound-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Tidebound — a tropical-island castaway survival game: gather, fish, survive the night, build a raft and sail home at dawn. You wash ashore with nothing on a palm island ringed by sea. Chop palms for wood, mine rocks, strip bushes for fibre, pick coconuts, and fish at the shoreline. Hunger and thirst drain steadily; night cold bites unless you are near firelight, a torch, or a shelter; storms roll in with wind and rain — rain fills your rain catcher, but being caught out in a storm chills you. Crabs hunt after dark and fear firelight; sharks own the deep water. Craft a campfire, fishing rod, torch, rain catcher and shelter, then build a raft in three stages — frame, sail, provisions — and sail away at dawn. Top-down canvas, static files, no build step, no external assets, all art drawn in code and all sound effects synthesized with WebAudio. Touch controls included (virtual joystick + action buttons).

## Run it

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000 in a browser
# (or just open game/index.html directly)
```

## Play

- **Move** WASD / arrow keys (touch: virtual joystick)
- **E** gather / cast & reel in your fishing line · **SPACE** swing your tool / attack
- **F** eat & drink · **1–8** craft · **P** pause · **M** mute · **R** restart
- **Crafting:** 1 campfire (5 wood + 3 stone) · 2 fishing rod (3 wood + 1 stone) · 3 torch (2 wood) · 4 rain catcher (4 wood + 2 stone) · 5 shelter (8 wood + 4 stone) · 6 raft frame (8 wood) · 7 raft sail (4 wood + 2 fibre) · 8 raft provisions (3 fish + 3 coconuts)
- **Win:** finish all three raft stages and survive until dawn. **Lose:** HP reaches 0.
- **Score:** days survived, resources gathered, crabs beaten, fish caught, +2000 rescue bonus. Best score is kept in localStorage.

## Tests

```sh
node --test tests/logic.test.mjs
```

## Dossier

```sh
node main.ts
# writes out/dossier.json (makefun/dossier/v1) from screenshots/
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=keen-quasar-41&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
