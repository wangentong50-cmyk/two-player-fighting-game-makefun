# two-player-fighting-game-makefun

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/wangentong50-cmyk/two-player-fighting-game-makefun/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/wangentong50-cmyk/two-player-fighting-game-makefun/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Ember vs Tide — a complete two-player fighting game on one keyboard. Two original fighters (Ember the fox flame, Tide the heron current) duel on a floating island dojo at sunset: health bars, a 60-second round timer, best-of-three rounds with a versus splash before each one, a MATCH POINT callout at 1-0 and a FINAL ROUND decider at 1-1, jabs, kicks, jump-in air kicks with steerable jumps, blocks, timed parries, air blocks that turn a jump-in aside, throws that beat blocks (jump them, or strike them out), guard breaks for turtling too long behind a block, rage at low health (harder hits, faster meter — the comeback is real, and a round won while raging is a COMEBACK!), combos that report their damage total when they end, counter hits, a taunt that banks meter while leaving you wide open, a super that launches with a gold-white flash and a frozen beat, a flawless round that earns PERFECT! and a full meter for the next one, a first clean hit that shouts FIRST BLOOD! and banks bonus meter, a 60-second clock that shouts FINAL 10 SECONDS! and pulses red as the round runs out, a heavy blow that pins a fighter to the wall for a WALL SPLAT!, a double jump for a second chance in the air, a meter-fed fireball with each fighter's own super — Ember's inferno bolt through the air, Tide's tidal wave along the ground (jump it!) — fireball clashes that feed both fighters' meters, hit-stop, sparks and a K.O. finish that flares the sunset — and when the match ends, the winner's screen breaks the match down in numbers (damage dealt, best combos, hits, fireballs, clashes, parries and throws) and gives the winner the last word. A tied timer does not end the round in a draw: sudden death drops both fighters to 1 hp and the next clean hit takes it. If both fighters fall on the same blow, the round is a draw — a DOUBLE K.O. banks no win for anyone. Everything is drawn in code; the game runs from static files with no network request.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — P1 plays with A/D/W/S + F (punch) + G (kick) + H (fireball) + J (throw) + T (taunt: +meter, wide open), P2 with the arrow keys + , (punch) + . (kick) + / (fireball) + ; (throw) + ' (taunt). Kick in the air for a diving kick, and hold A/D (or ←/→) mid-jump to steer the jump. Throws beat blocks, strikes beat throws. Press Enter to start, P to pause, M to mute, R for an instant rematch on the winner's screen.

---

<sub>Entered on [make.fun](https://make.fun/?ref=4sf28k82&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
