// Screenshot scenes: each one plays the real rules forward from a fresh
// match for a fixed number of steps, so the frame is what a short game
// really looks like and the same seed always gives the same frame.
// ?shot=title | fight | ko | counter | parry | super | clash | supers | airkick | throw | win
import { ARENA, BOLT, MATCH } from './config.js';
import { startMatch, stepMatch } from './game.js';

const blank = () => ({ left: false, right: false, jump: false, block: false, jab: false, kick: false, bolt: false, throw: false, taunt: false });

// The cover frame: a fireball in flight just after Ember's kick combo.
const FIGHT_FREEZE_FIGHT_FRAMES = 320;

function fightScript(f) {
  const i1 = blank();
  const i2 = blank();
  if (f < 60) { i1.right = true; i2.left = true; }
  else if (f === 70) i1.jab = true;
  else if (f === 100) i2.kick = true;
  else if (f === 140) i1.kick = true;
  else if (f === 180) i1.jab = true;
  else if (f === 210) i2.jab = true;
  else if (f === 240) i1.kick = true;
  else if (f === 290) i1.bolt = true;
  return [i1, i2];
}

export function stepFrames(match, count, script) {
  for (let f = 0; f < count; f += 1) {
    const [i1, i2] = script ? script(f) : [blank(), blank()];
    stepMatch(match, i1, i2);
  }
}

// Ember walks Tide down and finishes the round: a real KO, then the banner.
function koScript(match) {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    const gap = match.p2.x - match.p1.x;
    if (match.phase !== 'fight') return [i1, i2];
    if (gap > 95) { i1.right = true; return [i1, i2]; }
    if (match.p1.state === 'idle') {
      if (f % 3 === 0) i1.kick = true;
      else if (f % 3 === 1) i1.jab = true;
    }
    if (f % 5 === 0) i2.block = true;
    return [i1, i2];
  };
}

// The counter-hit frame: Tide winds up a kick, Ember's own kick snaps out
// inside its startup — COUNTER! on screen, sparks, Ember's leg extended.
function counterScript() {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (f < 70) { i1.right = true; i2.left = true; }
    else if (f === 79) i1.kick = true;
    else if (f === 80) i2.kick = true;
    return [i1, i2];
  };
}

// The parry frame: Tide raises her block a blink before Ember's kick
// lands — PARRY! in gold, a burst, and Ember staggering back.
function parryScript() {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (f < 70) { i1.right = true; i2.left = true; }
    else if (f === 80) i1.kick = true;
    else if (f >= 85) i2.block = true;
    return [i1, i2];
  };
}

// The super-bolt frame: Ember jabs a blocking Tide fifteen times to fill
// the meter — blocked jabs still pay meter, and Tide only takes chip
// damage — then she steps back for room and spends the full meter on an
// inferno bolt, frozen mid-flight: gold, glowing, trailing fire.
// The super-flash frame: walk in and fire the super at frame 45 — the
// bolt spawns 16 frames later, and the scene freezes 3 frames after
// that, mid-flash. The walk-in stays short on purpose: any closer and
// the bolt would hit Tide on the frame it spawns. The meter is staged
// by the scene, not earned here.
function superflashScript() {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (f < 45) { i1.right = true; i2.left = true; }
    else if (f === 45) { i1.bolt = true; }
    return [i1, i2];
  };
}

export function superScript() {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (f < 70) { i1.right = true; i2.left = true; }
    else if (f < 85) { i2.block = true; }
    else if (f < 385) {
      i2.block = true;
      if ((f - 85) % 20 === 0) i1.jab = true;
    } else if (f < 425) { i1.left = true; i2.block = true; }
    else if (f === 425) { i1.bolt = true; }
    return [i1, i2];
  };
}

// The clash frame: both fighters build meter on blocked jabs, step back
// for room, and throw fireballs together — the bolts meet mid-screen and
// cancel in a gold burst with CLASH! on screen. The script reads the
// match, so it walks back in whenever a blocked jab pushes the fighters
// apart, and it only fires once both hold 40 meter — a margin above the
// 30 a bolt costs, so the clash's +10 meter is plainly visible after.
function clashScript(match) {
  let jabCount = 0;
  let lastJabFrame = -100;
  let backSteps = 0;
  let fired = false;
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    if (match.p1.meter < 40 || match.p2.meter < 40) {
      const gap = match.p2.x - match.p1.x;
      if (gap > 95) { i1.right = true; i2.left = true; return [i1, i2]; }
      if (f - lastJabFrame >= 20) {
        if (jabCount % 2 === 0) { i1.jab = true; i2.block = true; }
        else { i2.jab = true; i1.block = true; }
        jabCount += 1;
        lastJabFrame = f;
      } else if (jabCount % 2 === 0) { i2.block = true; }
      else { i1.block = true; }
      return [i1, i2];
    }
    if (!fired) {
      if (backSteps < 40) { i1.left = true; i2.right = true; backSteps += 1; }
      else { i1.bolt = true; i2.bolt = true; fired = true; }
    }
    return [i1, i2];
  };
}

// The supers frame: both fighters build a full meter on blocked jabs,
// step back, and spend it — Tide's tidal wave rolls in along the ground
// while Ember jumps it and answers with her inferno bolt, frozen with
// both supers on screen at once.
function supersScript(match) {
  const JAB_EVERY = 24;
  const BLOCK_LEAD = 4;
  let jabCount = 0;
  let lastJabFrame = -100;
  let backSteps = 0;
  let charged = false;
  let waveFired = false;
  let jumped = false;
  let boltFired = false;
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    // Phase A: fill both meters on blocked jabs. Two traps here. First,
    // the hit is read during the attacker's update, so the defender's
    // state from the previous frame is what counts — and a block held
    // 8 frames or less is a parry (the attacker staggers and the rhythm
    // breaks), so the defender starts blocking BLOCK_LEAD frames before
    // the jab and the jab only fires once the defender's block is old
    // enough (blockFrame >= BLOCK_LEAD). Second, the phase is latched:
    // once both meters are full we never come back, even after Tide
    // spends his whole meter on the wave.
    if (!charged) {
      if (match.p1.meter >= 100 && match.p2.meter >= 100) { charged = true; }
      else {
        const defender = jabCount % 2 === 0 ? match.p2 : match.p1;
        const defInput = jabCount % 2 === 0 ? i2 : i1;
        const atkInput = jabCount % 2 === 0 ? i1 : i2;
        const gap = match.p2.x - match.p1.x;
        // Hold the block while the foe is mid-swing. This must be read
        // off the fighters' actual states, not the jab counter: the
        // counter flips to the next jab the frame the punch starts, so a
        // counter-based rule stops blocking the defender of the punch
        // still in the air.
        if (match.p2.state === 'attack') i1.block = true;
        if (match.p1.state === 'attack') i2.block = true;
        // Start the next block early, but only once in range, or the
        // defender blocks forever and nobody ever walks in.
        if (gap <= 95 && f >= lastJabFrame + JAB_EVERY - BLOCK_LEAD) defInput.block = true;
        if (f - lastJabFrame >= JAB_EVERY && gap <= 95 && defender.blockFrame >= BLOCK_LEAD) {
          atkInput.jab = true;
          jabCount += 1;
          lastJabFrame = f;
        } else if (gap > 95 && !defInput.block) {
          i1.right = true;
          i2.left = true;
        }
        return [i1, i2];
      }
    }
    if (backSteps < 40) { i1.left = true; i2.right = true; backSteps += 1; return [i1, i2]; }
    if (!waveFired) { i2.bolt = true; waveFired = true; return [i1, i2]; }
    const wave = match.bolts.find((b) => b.isWave);
    if (wave && !jumped && wave.x - match.p1.x < 150) { i1.jump = true; jumped = true; return [i1, i2]; }
    if (jumped && match.p1.onGround && !boltFired) { i1.bolt = true; boltFired = true; }
    return [i1, i2];
  };
}

// The air-kick frame: Tide is worn down to a sliver, Ember backs off to
// jump range, jumps in steering through the air and lands a diving kick
// for the K.O. — the new move and the round ending with a winner in one
// frame.
function airkickScript(match) {
  let phase = 'wear';
  let jumpFrame = -1;
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (phase === 'wear') {
      // Tide never attacks here, so no counter can finish her early:
      // a kick from 11 hp leaves 2, a jab from 11 leaves 6.
      if (match.p2.hp <= 10) { phase = 'approach'; return [i1, i2]; }
      if (gap > 95) { i1.right = true; return [i1, i2]; }
      if (match.p1.state === 'idle') {
        if (f % 3 === 0) i1.kick = true;
        else if (f % 3 === 1) i1.jab = true;
      }
      if (f % 5 === 0) i2.block = true;
      return [i1, i2];
    }
    if (phase === 'approach') {
      if (gap < 170) { i1.left = true; return [i1, i2]; }
      phase = 'jump';
      return [i1, i2];
    }
    if (phase === 'jump') {
      if (jumpFrame < 0) { i1.jump = true; i1.right = true; jumpFrame = f; return [i1, i2]; }
      const jf = f - jumpFrame;
      if (jf < 30) i1.right = true;
      if (jf === 14) i1.kick = true;
      return [i1, i2];
    }
    return [i1, i2];
  };
}

// The throw frame: Tide turtles behind her block, Ember walks in and
// grabs her clean through it — the foe tossed into the air with THROW!
// on screen, the answer to a blocker in one frame.
function throwScript(match) {
  let thrown = false;
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 80) { i1.right = true; i2.left = true; return [i1, i2]; }
    i2.block = true;
    if (!thrown && match.p1.state === 'idle') { i1.throw = true; thrown = true; }
    return [i1, i2];
  };
}

// The rage frame: Tide beats Ember down to her last quarter of health,
// Ember's RAGE! wakes with the red aura — then she turns it around and
// finishes the round with one raging kick. The comeback and the K.O. in
// a single frame.
function rageScript(match) {
  let phase = 'soften';
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (phase === 'soften') {
      // Tide jabs Ember down below 25 hp; Ember stands and takes it.
      if (match.p1.hp <= 25) { phase = 'wear'; return [i1, i2]; }
      if (gap > 85) { i1.right = true; i2.left = true; return [i1, i2]; }
      if (f % 24 === 0) i2.jab = true;
      return [i1, i2];
    }
    if (phase === 'wear') {
      // Ember, raging now, wears Tide down to one raging kick from a K.O.
      if (match.p2.hp <= 12) { phase = 'finish'; return [i1, i2]; }
      if (gap > 100) { i1.right = true; return [i1, i2]; }
      if (match.p1.state === 'idle') {
        if (f % 3 === 0) i1.kick = true;
        else if (f % 3 === 1) i1.jab = true;
      }
      if (f % 5 === 0) i2.block = true;
      return [i1, i2];
    }
    // Finish: one raging kick ends the round.
    if (gap > 130) i1.right = true;
    else if (match.p1.state === 'idle') i1.kick = true;
    return [i1, i2];
  };
}

// The sudden-death frame: both fighters turtle for the whole round, so
// the timer runs out tied — then both health bars sit at a sliver under
// the SUDDEN DEATH banner, and the next hit takes the round.
function suddenScript(match) {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    if (match.suddenDeath) return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 95) { i1.right = true; i2.left = true; }
    else { i1.block = true; i2.block = true; }
    return [i1, i2];
  };
}

// The guard-break frame: Tide turtles behind her block, Ember leans on
// it with five jabs — the fifth shatters the guard, Tide staggers wide
// open under the GUARD BREAK! shout, the answer to a blocker who never
// lets go.
function guardbreakScript(match) {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 90) { i1.right = true; i2.left = true; return [i1, i2]; }
    i2.block = true;
    // The first jab waits until Tide's block is old (past the parry
    // window), then one jab every 25 frames: five blocked jabs, and the
    // guard gives way.
    if (f > 40 && f % 25 === 0) i1.jab = true;
    return [i1, i2];
  };
}

// The air-block frame: both fighters jump together, Ember dives in with
// an air kick — and Tide, guard up mid-air, turns it aside with a BLOCKED
// spark instead of taking the full kick. The jump-in has an answer now.
function airblockScript(match) {
  let jumpFrame = -1;
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 95) { i1.right = true; i2.left = true; return [i1, i2]; }
    if (match.p1.onGround && match.p2.onGround && jumpFrame < 0) {
      i1.jump = true; i2.jump = true; jumpFrame = f; return [i1, i2];
    }
    if (jumpFrame >= 0) {
      const jf = f - jumpFrame;
      if (jf < 30) i1.right = true;
      if (jf === 14) i1.kick = true;
      if (!match.p2.onGround) i2.block = true;
      // Both feet back down with no block landed: jump again and retry.
      if (match.p1.onGround && match.p2.onGround) jumpFrame = -1;
    }
    return [i1, i2];
  };
}

// The combo frame: Ember lands three quick jabs — 3 HITS, 15 damage —
// then lets the combo timer run out, and the total pops up above her:
// "3 HITS · 15 DMG", the combo's story in one line.
function comboScript(match) {
  let jabs = 0;
  let lastJab = -100;
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 90) { i1.right = true; i2.left = true; return [i1, i2]; }
    if (jabs < 3 && f - lastJab >= 25 && match.p1.state === 'idle') {
      i1.jab = true; jabs += 1; lastJab = f;
    }
    return [i1, i2];
  };
}

// The taunt frame: Ember walks in and mocks Tide from mid-range — arm
// raised, TAUNT! in gold overhead, the meter visibly fuller. Swagger
// with a price: the pose holds for 40 frames.
function tauntScript(match) {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 200) { i1.right = true; i2.left = true; return [i1, i2]; }
    if (match.p1.state === 'idle') i1.taunt = true;
    return [i1, i2];
  };
}

// The first-blood frame: Ember walks in and lands the round's first
// clean hit — FIRST BLOOD! shouts over Tide in red.
function firstbloodScript(match) {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 60) { i1.right = true; i2.left = true; return [i1, i2]; }
    i1.jab = true;
    return [i1, i2];
  };
}

// The timer-danger frame: a mid-fight trade with the clock staged at
// 10.5 seconds — the warning fires 30 frames in, and the scene freezes
// 10 frames after that, red clock pulsing.
function timerdangerScript() {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (f < 40) { i1.right = true; i2.left = true; }
    else if (f % 3 === 0) { i1.jab = true; i2.jab = true; }
    return [i1, i2];
  };
}

// The wall-splat frame: Tide pinned against the right wall, Ember
// walks in and kicks — the heavy blow sticks Tide to the wall.
function wallsplatScript(match) {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (match.phase !== 'fight') return [i1, i2];
    const gap = match.p2.x - match.p1.x;
    if (gap > 130) { i1.right = true; return [i1, i2]; }
    i1.kick = true;
    return [i1, i2];
  };
}

// The double-jump frame: Ember jumps, jumps again near the apex while
// steering toward Tide, and dives in with an air kick.
function doublejumpScript() {
  return (f) => {
    const i1 = blank();
    const i2 = blank();
    if (f < 35) i1.right = true;
    if (f === 0 || f === 18) i1.jump = true;
    if (f === 30) i1.kick = true;
    return [i1, i2];
  };
}

export function stageShot(name, match) {
  if (name === 'doublejump') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = doublejumpScript();
    for (let f = 0; f < 4000 && !(match.p1.state === 'attack' && match.p1.attack === 'airkick'); f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 8 frames into the dive: Ember is high in the air above
    // Tide, foot out, the double jump spent.
    stepFrames(match, 8, null);
    return;
  }
  if (name === 'wallsplat') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    match.p2.x = ARENA.right - 2;
    const script = wallsplatScript(match);
    for (let f = 0; f < 4000 && match.wallSplats === 0; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 8 frames after the splat: the WALL SPLAT! shout (42
    // frames) is still full on screen.
    stepFrames(match, 8, null);
    return;
  }
  if (name === 'timerdanger') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    match.timeLeft = 10.5;
    stepFrames(match, 40, timerdangerScript());
    return;
  }
  if (name === 'firstblood') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Freeze 8 frames after the first blood lands: the shout (42
    // frames) is still full on screen.
    const script = firstbloodScript(match);
    for (let f = 0; f < 4000 && !match.firstBlood; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    stepFrames(match, 8, null);
    return;
  }
  if (name === 'taunt') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = tauntScript(match);
    for (let f = 0; f < 20000 && match.p1.state !== 'taunt'; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 10 frames into the pose: the TAUNT! shout (42 frames) is
    // still full and the arm is still raised.
    stepFrames(match, 10, null);
    return;
  }
  if (name === 'matchpoint') {
    // Ember takes round 1, and round 2 opens with her one round from
    // the match: MATCH POINT under her health bar, ROUND 2 above.
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = koScript(match);
    for (let f = 0; f < 20000 && match.phase !== 'roundEnd'; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    for (let f = 0; f < 20000 && match.phase !== 'intro'; f += 1) {
      stepMatch(match, blank(), blank());
    }
    stepFrames(match, 30, null);
    return;
  }
  if (name === 'pause') {
    // Freeze mid-fight with the pause on: jabs and kicks have already
    // traded, a fireball is in the air, and PAUSED sits over it all.
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    stepFrames(match, 320, fightScript);
    match.paused = true;
    return;
  }
  if (name === 'doubleko') {
    // Both fighters at a sliver, two fireballs already in flight toward
    // each other — they land on the same step, and the round is a draw.
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    for (let f = 0; f < 70; f += 1) {
      const a = blank(); a.right = true;
      const b = blank(); b.left = true;
      stepMatch(match, a, b);
    }
    match.p1.hp = 5;
    match.p2.hp = 5;
    match.bolts.push({
      x: match.p2.x - 10, y: match.p2.y - 105, vx: 7.5,
      owner: match.p1, life: BOLT.life, radius: BOLT.radius, damage: 8, isSuper: false,
    });
    match.bolts.push({
      x: match.p1.x + 10, y: match.p1.y - 105, vx: -7.5,
      owner: match.p2, life: BOLT.life, radius: BOLT.radius, damage: 8, isSuper: false,
    });
    stepMatch(match, blank(), blank());
    // Freeze 30 frames into the round end: the DRAW banner is full size.
    stepFrames(match, 30, null);
    return;
  }
  if (name === 'final') {
    // A decider, staged for real: Ember takes round 1, Tide takes
    // round 2, and round 3 opens as the FINAL ROUND.
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const winRound = () => {
      const script = koScript(match);
      for (let f = 0; f < 20000 && match.phase !== 'roundEnd'; f += 1) {
        const [i1, i2] = script(f);
        stepMatch(match, i1, i2);
      }
      for (let f = 0; f < 20000 && match.phase !== 'intro'; f += 1) {
        stepMatch(match, blank(), blank());
      }
    };
    // Round 1 goes to Ember with the standard KO script; round 2 must
    // go to Tide, so mirror it: Tide walks Ember down instead.
    winRound();
    const tideScript = (f) => {
      const i1 = blank();
      const i2 = blank();
      if (match.phase !== 'fight') return [i1, i2];
      const gap = match.p2.x - match.p1.x;
      if (gap > 95) { i2.left = true; return [i1, i2]; }
      if (match.p2.state === 'idle') {
        if (f % 3 === 0) i2.kick = true;
        else if (f % 3 === 1) i2.jab = true;
      }
      if (f % 5 === 0) i1.block = true;
      return [i1, i2];
    };
    for (let f = 0; f < 20000 && match.phase !== 'roundEnd'; f += 1) {
      const [i1, i2] = tideScript(f);
      stepMatch(match, i1, i2);
    }
    for (let f = 0; f < 20000 && match.phase !== 'intro'; f += 1) {
      stepMatch(match, blank(), blank());
    }
    // Freeze 40 frames into the decider's intro: FINAL ROUND up, EMBER
    // VS TIDE beneath it.
    stepFrames(match, 40, null);
    return;
  }
  if (name === 'intro') {
    // Freeze mid-round-banner: ROUND 1 up, EMBER VS TIDE beneath it.
    startMatch(match);
    stepFrames(match, 40, null);
    return;
  }
  if (name === 'combo') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = comboScript(match);
    for (let f = 0; f < 20000 && !match.p1.comboShown; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 10 frames after the total pops: the gold "3 HITS · 15 DMG"
    // line is still full above Ember.
    stepFrames(match, 10, null);
    return;
  }
  if (name === 'airblock') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = airblockScript(match);
    for (let f = 0; f < 20000 && match.p2.hp >= 100; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 6 frames after the block: the BLOCKED shout (42 frames)
    // and the blue guard spark are still on screen.
    stepFrames(match, 6, null);
    return;
  }
  if (name === 'guardbreak') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = guardbreakScript(match);
    for (let f = 0; f < 20000 && match.guardBreaks < 1; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 12 frames after the break: the GUARD BREAK! shout (42
    // frames) is still full and the red burst is on screen.
    stepFrames(match, 12, null);
    return;
  }
  if (name === 'sudden') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = suddenScript(match);
    for (let f = 0; f < 20000 && !match.suddenDeath; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 45 frames into sudden death: the banner is still up, both
    // fighters are alive at 1 hp, and the SD clock reads in the HUD.
    stepFrames(match, 45, null);
    return;
  }
  if (name === 'comeback') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Ember wins the round while raging: the roundEnd banner reads
    // COMEBACK! with the red rage aura and the RAGE! shout still up.
    const script = rageScript(match);
    for (let f = 0; f < 20000 && match.phase !== 'roundEnd'; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    stepFrames(match, 8, null);
    return;
  }
  if (name === 'rage') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = rageScript(match);
    for (let f = 0; f < 20000 && match.phase !== 'roundEnd'; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 8 frames into the round end: the K.O. banner is full size
    // and Ember's red rage aura and the RAGE! shout are still on screen.
    stepFrames(match, 8, null);
    return;
  }
  if (name === 'throw') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = throwScript(match);
    for (let f = 0; f < 20000 && match.throws < 1; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 14 frames after the grab: the throw's own 8-frame hitstop
    // freezes the first of them, then the foe rises clear of the ground —
    // the toss reads — while the THROW! shout (42 frames) is still full.
    stepFrames(match, 14, null);
    return;
  }
  if (name === 'airkick') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = airkickScript(match);
    for (let f = 0; f < 20000 && match.phase !== 'roundEnd'; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    // Freeze 8 frames into the round end: the K.O. banner is full size
    // and the KO burst, the hit sparks and the AIR KICK! shout are
    // still on screen.
    stepFrames(match, 8, null);
    return;
  }
  if (name === 'supers') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Step until Ember's inferno bolt is in flight while Tide's wave is
    // still rolling, then freeze four frames later: both supers, one frame.
    const script = supersScript(match);
    for (let f = 0; f < 20000; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
      const bolt = match.bolts.some((b) => b.isSuper && !b.isWave);
      const wave = match.bolts.some((b) => b.isWave);
      if (bolt && wave) break;
    }
    stepFrames(match, 4, null);
    return;
  }
  if (name === 'clash') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Step until the bolts have clashed, then freeze three frames later:
    // the gold burst and the CLASH! shout are still on screen.
    const script = clashScript(match);
    for (let f = 0; f < 20000 && match.clashes < 1; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    stepFrames(match, 3, null);
    return;
  }
  if (name === 'superflash') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // A full meter is staged directly: the scene is about the launch
    // flash, not about earning the meter first. Walk in, fire the super
    // at frame 45, freeze 3 frames after it spawns (frame 64): the
    // flash is still ~60% bright, the SUPER! shout is fresh, the bolt
    // is just leaving the hand.
    match.p1.meter = 100;
    stepFrames(match, 64, superflashScript());
    return;
  }
  if (name === 'super') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Bolt input at frame 425, it spawns 16 frames later, freeze 8
    // frames into its flight: the gold bolt, its glow and its trail.
    stepFrames(match, 449, superScript());
    return;
  }
  if (name === 'fight') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    stepFrames(match, FIGHT_FREEZE_FIGHT_FRAMES, fightScript);
    return;
  }
  if (name === 'parry') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Freeze three frames after the parry lands: the shout, the gold
    // burst and Ember staggering are all still on screen.
    stepFrames(match, 94, parryScript());
    return;
  }
  if (name === 'counter') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Freeze three frames after the counter lands: the shout, the sparks
    // and Ember's extended kick are all still on screen.
    stepFrames(match, 93, counterScript());
    return;
  }
  if (name === 'win') {
    // A whole match, played out for real: two rounds won, then the
    // winner's banner with both round pips lit.
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = koScript(match);
    for (let f = 0; f < 20000 && match.phase !== 'matchEnd'; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
    }
    stepFrames(match, 60, null);
    return;
  }
  if (name === 'perfect') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    // Tide never attacks in koScript, so Ember's KO is flawless — the
    // roundEnd banner reads PERFECT! and the meter carry is banked.
    const script = koScript(match);
    for (let f = 0; f < 4000; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
      if (match.phase === 'roundEnd') break;
    }
    // Freeze 30 frames into roundEnd: the PERFECT! banner is up and
    // the loser is down on the ground.
    stepFrames(match, 30, null);
    return;
  }
  if (name === 'ko') {
    startMatch(match);
    stepFrames(match, MATCH.introFrames, null);
    const script = koScript(match);
    for (let f = 0; f < 4000; f += 1) {
      const [i1, i2] = script(f);
      stepMatch(match, i1, i2);
      if (match.phase === 'roundEnd') break;
    }
    // Let the K.O. banner pop and the loser settle on the ground.
    stepFrames(match, 45, null);
    return;
  }
  // Title: let the fighters idle and the petals drift for two seconds.
  stepFrames(match, 120, null);
}
