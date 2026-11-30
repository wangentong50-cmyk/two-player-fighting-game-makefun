// Screenshot scenes: each one plays the real rules forward from a fresh
// match for a fixed number of steps, so the frame is what a short game
// really looks like and the same seed always gives the same frame.
// ?shot=title | fight | ko
import { MATCH } from './config.js';
import { startMatch, stepMatch } from './game.js';

const blank = () => ({ left: false, right: false, jump: false, block: false, jab: false, kick: false, bolt: false });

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

function stepFrames(match, count, script) {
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
function superScript() {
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

export function stageShot(name, match) {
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
