// Browser wiring: the canvas, the keyboard, the animation loop, and the
// ?shot= / ?selftest= modes the screenshots and the checks run on.
import { ARENA, CONTROLS, VIEW } from './config.js';
import { createMatch, renderMatch, startMatch, stepMatch } from './game.js';
import { stageShot } from './shots.js';
import { setMuted, toggleMute, isMuted, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const match = createMatch(20261129);

const held = new Set();
const pressed = new Set();

function readInput(controls) {
  return {
    left: held.has(controls.left),
    right: held.has(controls.right),
    jump: pressed.has(controls.jump),
    block: held.has(controls.block),
    jab: pressed.has(controls.jab),
    kick: pressed.has(controls.kick),
    bolt: pressed.has(controls.bolt),
    throw: pressed.has(controls.throw),
    taunt: pressed.has(controls.taunt),
  };
}

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
  if (!event.repeat) pressed.add(event.code);
  held.add(event.code);
  unlockAudio();
  if (event.code === 'Enter') advance();
  if (event.code === 'KeyR') advance();
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'KeyP') match.paused = !match.paused;
});
window.addEventListener('keyup', (event) => { held.delete(event.code); });
canvas.addEventListener('mousedown', () => { unlockAudio(); advance(); });

function advance() {
  if (match.phase === 'title') startMatch(match);
  else if (match.phase === 'matchEnd' && match.phaseFrame > 60) startMatch(match);
}

// ---- Screenshot mode: one deterministic frame, then stop. ----
const shot = params.get('shot');
if (shot) {
  // The mute frame mutes first, so the HUD's MUTED tag is in the shot.
  if (shot === 'mute') toggleMute();
  stageShot(shot, match);
  renderMatch(ctx, match);
  document.title = `shot:${shot}`;
} else if (params.get('selftest') === '1') {
  // Headless check: drive a scripted fight and report what happened.
  const report = selfTest();
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(report);
  document.body.appendChild(pre);
  document.title = report.ok ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  renderMatch(ctx, match);
} else {
  // ---- Live play. ----
  (function loop() {
    if (match.phase === 'fight' || match.phase === 'intro' || match.phase === 'roundEnd' || match.phase === 'matchEnd' || match.phase === 'title') {
      stepMatch(match, readInput(CONTROLS.p1), readInput(CONTROLS.p2));
    }
    pressed.clear();
    renderMatch(ctx, match);
    requestAnimationFrame(loop);
  })();
}

function selfTest() {
  const issues = [];
  try {
    // Mute toggle check: M used to mute only, never unmute — the key must
    // flip the sound off and back on again.
    if (isMuted()) issues.push('sound starts muted');
    if (!toggleMute() || !isMuted()) issues.push('first M press did not mute');
    if (toggleMute() || isMuted()) issues.push('second M press did not unmute');
    startMatch(match);
    // Scripted bout: both walk in, trade jabs and kicks, fire bolts.
    const script = (frame) => {
      // The first 95 frames are the ROUND 1 intro; the fight starts after.
      const f = frame - 95;
      const i1 = { left: false, right: false, jump: false, block: false, jab: false, kick: false, bolt: false, throw: false };
      const i2 = { ...i1 };
      if (f < 0) return [i1, i2];
      if (f < 60) { i1.right = true; i2.left = true; }
      else if (f === 70) i1.jab = true;
      else if (f === 100) i2.kick = true;
      else if (f === 140) i1.kick = true;
      else if (f === 180) i1.jab = true;
      else if (f === 210) i2.jab = true;
      else if (f === 240) i1.kick = true;
      else if (f === 290) i1.bolt = true;
      else if (f === 320) i2.jab = true;
      else if (f === 350) i2.kick = true;
      else if (f === 400) i2.bolt = true;
      else if (f === 430) { i1.right = true; i1.jab = true; }
      else if (f === 470) i2.kick = true;
      else if (f === 500) { i1.jump = true; }
      else if (f === 540) i1.kick = true;
      else if (f === 570) { i2.right = true; i2.jab = true; }
      return [i1, i2];
    };
    for (let frame = 0; frame < 600; frame += 1) {
      const [i1, i2] = script(frame);
      stepMatch(match, i1, i2);
    }
    if (match.boltsFired < 1) issues.push(`no fireball was fired (bolts=${match.boltsFired})`);
    if (match.p1.hp >= 100 && match.p2.hp >= 100) issues.push('nobody took damage');
    if (match.timeLeft >= 60) issues.push('round timer never ran');
    if (match.effects.particles.length < 0) issues.push('unreachable');
    // Parry check: a fresh match, Tide blocks a blink before Ember's
    // kick lands — the blow must be parried, Ember staggered, Tide unhurt.
    const idle = () => ({ left: false, right: false, jump: false, block: false, jab: false, kick: false, bolt: false, throw: false });
    const m2 = createMatch(777);
    startMatch(m2);
    for (let f = 0; f < 95; f += 1) stepMatch(m2, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m2, a, b);
    }
    for (let f = 0; f < 20; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 5) a.kick = true;
      if (f >= 10) b.block = true;
      stepMatch(m2, a, b);
    }
    if (m2.parries !== 1) issues.push(`parry never fired (parries=${m2.parries})`);
    if (m2.p2.hp !== 100) issues.push(`parry let damage through (tide hp=${m2.p2.hp})`);
    if (m2.p1.state !== 'hit') issues.push(`attacker not staggered after parry (state=${m2.p1.state})`);
    // Combo check: Ember lands two jabs in a row — the counter must read 2.
    const m3 = createMatch(888);
    startMatch(m3);
    for (let f = 0; f < 95; f += 1) stepMatch(m3, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m3, a, b);
    }
    for (let f = 0; f < 60; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) a.jab = true;
      if (f === 25) a.jab = true;
      stepMatch(m3, a, b);
    }
    if (m3.p1.combo < 2) issues.push(`combo counter never reached 2 (combo=${m3.p1.combo})`);
    // Clash check: the scripted clash scene must end with the two
    // fireballs cancelled mid-air and both meters fed by the clash.
    const m4 = createMatch(999);
    stageShot('clash', m4);
    if (m4.clashes !== 1) issues.push(`fireball clash never fired (clashes=${m4.clashes})`);
    if (m4.p1.meter < 10 || m4.p2.meter < 10) issues.push(`clash paid no meter (p1=${m4.p1.meter} p2=${m4.p2.meter})`);
    // Wave check: Tide's super is a ground wave — it must spawn as a
    // wave (not a bolt), hurt a grounded Ember, and pass harmlessly
    // under an Ember who jumps it.
    const m5 = createMatch(556);
    startMatch(m5);
    for (let f = 0; f < 95; f += 1) stepMatch(m5, idle(), idle());
    m5.p2.meter = 100;
    for (let f = 0; f < 20; f += 1) {
      const b = idle();
      if (f === 0) b.bolt = true;
      stepMatch(m5, idle(), b);
    }
    if (!m5.bolts.some((b) => b.isWave)) issues.push('tide super did not spawn a wave');
    if (m5.bolts.some((b) => b.isSuper && !b.isWave)) issues.push('tide super spawned a bolt instead of a wave');
    for (let f = 0; f < 200 && m5.bolts.some((b) => b.isWave); f += 1) stepMatch(m5, idle(), idle());
    if (m5.p1.hp >= 100) issues.push(`grounded ember took no wave damage (hp=${m5.p1.hp})`);
    const m6 = createMatch(557);
    startMatch(m6);
    for (let f = 0; f < 95; f += 1) stepMatch(m6, idle(), idle());
    m6.p2.meter = 100;
    for (let f = 0; f < 20; f += 1) {
      const b = idle();
      if (f === 0) b.bolt = true;
      stepMatch(m6, idle(), b);
    }
    let jumped = false;
    for (let f = 0; f < 200 && m6.bolts.some((b) => b.isWave); f += 1) {
      const a = idle();
      const w = m6.bolts.find((b) => b.isWave);
      if (w && !jumped && w.x - m6.p1.x < 150) { a.jump = true; jumped = true; }
      stepMatch(m6, a, idle());
    }
    if (!jumped) issues.push('wave never came close enough to jump');
    if (m6.p1.hp !== 100) issues.push(`jumped ember still took wave damage (hp=${m6.p1.hp})`);
    // Air-kick check: a jump can be steered, and a kick in the air is a
    // diving kick that connects from above — the jump-in is a real move.
    const m7 = createMatch(558);
    startMatch(m7);
    for (let f = 0; f < 95; f += 1) stepMatch(m7, idle(), idle());
    m7.p2.hp = 10;
    const x0 = m7.p1.x;
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m7, a, b);
    }
    for (let f = 0; f < 60; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) { a.jump = true; a.right = true; }
      else if (f < 30) a.right = true;
      if (f === 14) a.kick = true;
      stepMatch(m7, a, b);
    }
    if (m7.p1.x <= x0) issues.push(`jump steering never moved the fighter (x=${m7.p1.x} from ${x0})`);
    if (m7.p2.hp >= 10) issues.push(`air kick never connected (tide hp=${m7.p2.hp})`);
    // Scene check: the air-kick screenshot scene must end in a K.O.
    const m8 = createMatch(559);
    stageShot('airkick', m8);
    if (m8.phase !== 'roundEnd' || m8.p2.hp !== 0) issues.push(`airkick scene did not end in a K.O. (phase=${m8.phase} tide hp=${m8.p2.hp})`);
    // Throw check: a throw grabs a blocking foe clean through the block —
    // 12 damage, the foe tossed into the air — and a jumping foe is out
    // of reach, so the throw whiffs and the jumper is unhurt.
    const m9 = createMatch(560);
    startMatch(m9);
    for (let f = 0; f < 95; f += 1) stepMatch(m9, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m9, a, b);
    }
    for (let f = 0; f < 30; f += 1) {
      const a = idle();
      const b = idle();
      b.block = true;
      if (f === 0) a.throw = true;
      stepMatch(m9, a, b);
    }
    if (m9.throws !== 1) issues.push(`throw never landed on a blocking foe (throws=${m9.throws})`);
    if (m9.p2.hp !== 88) issues.push(`throw damage wrong on a blocking foe (tide hp=${m9.p2.hp})`);
    if (m9.p2.onGround) issues.push('thrown foe never left the ground');
    const m10 = createMatch(561);
    startMatch(m10);
    for (let f = 0; f < 95; f += 1) stepMatch(m10, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m10, a, b);
    }
    for (let f = 0; f < 30; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) { a.throw = true; b.jump = true; }
      stepMatch(m10, a, b);
    }
    if (m10.throws !== 0) issues.push(`throw grabbed a jumping foe (throws=${m10.throws})`);
    if (m10.p2.hp !== 100) issues.push(`throw hurt a jumping foe (tide hp=${m10.p2.hp})`);
    // Scene check: the throw screenshot scene must end with the grab.
    const m11 = createMatch(562);
    stageShot('throw', m11);
    if (m11.throws !== 1) issues.push(`throw scene never landed the grab (throws=${m11.throws})`);
    // Rage check: a fighter at 25 hp or less is raging — a jab hits 50%
    // harder (5 -> 8) and builds meter twice as fast (7 -> 14).
    const m12 = createMatch(563);
    startMatch(m12);
    for (let f = 0; f < 95; f += 1) stepMatch(m12, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m12, a, b);
    }
    m12.p1.hp = 20;
    if (!m12.p1.raging) issues.push('rage never triggered at 20 hp');
    if (m12.p2.raging) issues.push('rage triggered on a healthy fighter');
    const hpBefore = m12.p2.hp;
    const meterBefore = m12.p1.meter;
    for (let f = 0; f < 30; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) a.jab = true;
      stepMatch(m12, a, b);
    }
    if (m12.p2.hp !== hpBefore - 8) issues.push(`raging jab damage wrong (tide hp=${m12.p2.hp}, expected ${hpBefore - 8})`);
    if (m12.p1.meter < meterBefore + 14) issues.push(`rage meter gain not doubled (meter=${m12.p1.meter}, expected >= ${meterBefore + 14})`);
    if (!m12.p1.raged) issues.push('rage shout never fired on entering rage');
    // Scene check: the rage screenshot scene must end in a K.O. with
    // Ember raging — the comeback and the finish in one frame.
    const m13 = createMatch(564);
    stageShot('rage', m13);
    if (m13.phase !== 'roundEnd' || m13.p2.hp !== 0) issues.push(`rage scene did not end in a K.O. (phase=${m13.phase} tide hp=${m13.p2.hp})`);
    if (!m13.p1.raging) issues.push('rage scene ended with Ember not raging');
    // Stats check: two jabs in a row count 10 damage dealt and a best
    // combo of 2; a fireball that lands adds its 8 on top.
    const m14 = createMatch(565);
    startMatch(m14);
    for (let f = 0; f < 95; f += 1) stepMatch(m14, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m14, a, b);
    }
    for (let f = 0; f < 60; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) a.jab = true;
      if (f === 25) a.jab = true;
      stepMatch(m14, a, b);
    }
    if (m14.p1.dmgDealt !== 10) issues.push(`damage dealt miscounted (dmgDealt=${m14.p1.dmgDealt}, expected 10)`);
    if (m14.p1.maxCombo !== 2) issues.push(`best combo miscounted (maxCombo=${m14.p1.maxCombo}, expected 2)`);
    if (m14.hitsLanded !== 2) issues.push(`landed hits miscounted (hitsLanded=${m14.hitsLanded}, expected 2)`);
    // Scene check: the win screenshot scene must end with a winner and
    // real numbers on the stats panel — the match's story, not just a KO.
    const m15 = createMatch(566);
    stageShot('win', m15);
    if (m15.phase !== 'matchEnd' || !m15.winner) issues.push(`win scene did not end the match (phase=${m15.phase})`);
    if (m15.p1.dmgDealt + m15.p2.dmgDealt <= 0) issues.push('win scene recorded no damage dealt');
    if (m15.p1.maxCombo < 1 && m15.p2.maxCombo < 1) issues.push('win scene recorded no combo');
    // Sudden-death check: a tied timer drops both fighters to 1 hp
    // instead of a draw, and the next clean hit takes the round.
    const m16 = createMatch(567);
    startMatch(m16);
    for (let f = 0; f < 95; f += 1) stepMatch(m16, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m16, a, b);
    }
    m16.timeLeft = 0.05;
    for (let f = 0; f < 10; f += 1) stepMatch(m16, idle(), idle());
    if (!m16.suddenDeath) issues.push('tied timer did not start sudden death');
    if (m16.p1.hp !== 1 || m16.p2.hp !== 1) issues.push(`sudden death did not set both fighters to 1 hp (p1=${m16.p1.hp} p2=${m16.p2.hp})`);
    if (m16.phase !== 'fight') issues.push(`sudden death ended the round early (phase=${m16.phase})`);
    // The sudden-death trigger freezes the fight for 6 frames, and a jab
    // pressed inside the freeze is lost — so the jab goes in after it.
    for (let f = 0; f < 60 && m16.phase === 'fight'; f += 1) {
      const a = idle();
      if (f === 10) a.jab = true;
      stepMatch(m16, a, idle());
    }
    if (m16.phase !== 'roundEnd' || m16.roundWinner !== m16.p1) issues.push(`next hit did not take the sudden-death round (phase=${m16.phase} winner=${m16.roundWinner?.key})`);
    // A non-tied timer still ends the round on time, as before.
    const m17 = createMatch(568);
    startMatch(m17);
    for (let f = 0; f < 95; f += 1) stepMatch(m17, idle(), idle());
    m17.p1.hp = 60;
    m17.p2.hp = 50;
    m17.timeLeft = 0.05;
    for (let f = 0; f < 10; f += 1) stepMatch(m17, idle(), idle());
    if (m17.phase !== 'roundEnd' || m17.endKind !== 'time' || m17.roundWinner !== m17.p1) {
      issues.push(`non-tied timer did not end the round on time (phase=${m17.phase} kind=${m17.endKind})`);
    }
    if (m17.suddenDeath) issues.push('non-tied timer wrongly started sudden death');
    // Scene check: the sudden-death screenshot scene must reach sudden
    // death with both fighters alive at 1 hp.
    const m18 = createMatch(569);
    stageShot('sudden', m18);
    if (!m18.suddenDeath) issues.push('sudden scene never reached sudden death');
    if (m18.phase !== 'fight' || m18.p1.hp !== 1 || m18.p2.hp !== 1) {
      issues.push(`sudden scene froze in the wrong state (phase=${m18.phase} p1hp=${m18.p1.hp} p2hp=${m18.p2.hp})`);
    }
    // Guard-break check: five blocked jabs inside the window shatter the
    // guard — the defender staggers long, down five chip damage — while
    // four blocked jabs leave the guard standing.
    const m19 = createMatch(570);
    startMatch(m19);
    for (let f = 0; f < 95; f += 1) stepMatch(m19, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m19, a, b);
    }
    let broke = false;
    for (let f = 0; f < 200 && !broke; f += 1) {
      const a = idle();
      const b = idle();
      b.block = true;
      if (f > 40 && f % 25 === 0) a.jab = true;
      stepMatch(m19, a, b);
      if (m19.guardBreaks === 1) broke = true;
    }
    if (!broke) issues.push('guard never broke under five blocked jabs');
    if (m19.p2.hp !== 95) issues.push(`guard-break chip wrong (tide hp=${m19.p2.hp}, expected 95)`);
    if (m19.p2.state !== 'hit') issues.push(`guard break did not stagger the defender (state=${m19.p2.state})`);
    if (m19.p2.hitstun !== 45) issues.push(`guard-break stagger wrong (hitstun=${m19.p2.hitstun}, expected 45)`);
    const m19b = createMatch(571);
    startMatch(m19b);
    for (let f = 0; f < 95; f += 1) stepMatch(m19b, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m19b, a, b);
    }
    for (let f = 0; f < 145; f += 1) {
      const a = idle();
      const b = idle();
      b.block = true;
      if (f > 40 && f % 25 === 0) a.jab = true;
      stepMatch(m19b, a, b);
    }
    if (m19b.guardBreaks !== 0) issues.push(`guard broke early (guardBreaks=${m19b.guardBreaks})`);
    if (m19b.p2.hp !== 96) issues.push(`four blocked jabs chip wrong (tide hp=${m19b.p2.hp}, expected 96)`);
    // Scene check: the guard-break screenshot scene must end with the
    // guard shattered and the defender staggered under the shout.
    const m20 = createMatch(572);
    stageShot('guardbreak', m20);
    if (m20.guardBreaks !== 1) issues.push(`guardbreak scene never broke the guard (guardBreaks=${m20.guardBreaks})`);
    if (m20.p2.state !== 'hit') issues.push(`guardbreak scene ended with the defender not staggered (state=${m20.p2.state})`);
    // Air-block check: holding block in the air guards — the fighter's
    // state is block while airborne — and a diving kick into that guard
    // is turned aside for 1 chip damage instead of the full 10.
    const m21 = createMatch(573);
    startMatch(m21);
    for (let f = 0; f < 95; f += 1) stepMatch(m21, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m21, a, b);
    }
    for (let f = 0; f < 10; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) { a.jump = true; b.jump = true; }
      if (f >= 1) b.block = true;
      stepMatch(m21, a, b);
    }
    if (m21.p2.state !== 'block' || m21.p2.onGround) {
      issues.push(`air block never engaged (state=${m21.p2.state} onGround=${m21.p2.onGround})`);
    }
    const m21b = createMatch(574);
    startMatch(m21b);
    for (let f = 0; f < 95; f += 1) stepMatch(m21b, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m21b, a, b);
    }
    for (let f = 0; f < 60; f += 1) {
      const a = idle();
      const b = idle();
      if (f === 0) { a.jump = true; b.jump = true; }
      else if (f < 30) a.right = true;
      if (f === 14) a.kick = true;
      if (f >= 1 && !m21b.p2.onGround) b.block = true;
      stepMatch(m21b, a, b);
    }
    if (m21b.p2.hp !== 99) issues.push(`air block let the kick through (tide hp=${m21b.p2.hp}, expected 99)`);
    // Scene check: the air-block screenshot scene must end with Tide's
    // guard turning the diving kick aside for chip damage only.
    const m22 = createMatch(575);
    stageShot('airblock', m22);
    if (m22.p2.hp !== 99) issues.push(`airblock scene did not end on a blocked kick (tide hp=${m22.p2.hp}, expected 99)`);
    if (m22.phase !== 'fight') issues.push(`airblock scene left the fight (phase=${m22.phase})`);
    // Combo-total check: three quick jabs are a 3-hit combo for 15
    // damage, and when the timer runs out the total pops up above the
    // attacker — then the count resets for the next combo.
    const m23 = createMatch(576);
    stageShot('combo', m23);
    if (!m23.p1.comboShown) issues.push('combo total never popped up');
    if (m23.p1.maxCombo !== 3) issues.push(`combo count wrong (maxCombo=${m23.p1.maxCombo}, expected 3)`);
    if (m23.p1.dmgDealt !== 15) issues.push(`combo damage wrong (dmgDealt=${m23.p1.dmgDealt}, expected 15)`);
    if (m23.p1.combo !== 0) issues.push(`combo did not reset after the total (combo=${m23.p1.combo})`);
    // K.O. flare check: a round that ends in a K.O. flares the sunset,
    // and the flare is still burning a few frames into the round end —
    // while a round that ends on time leaves the stage alone.
    const m24 = createMatch(577);
    stageShot('airkick', m24);
    if (m24.stage.koFlash <= 0.5) issues.push(`K.O. did not flare the stage (koFlash=${m24.stage.koFlash})`);
    const m25 = createMatch(578);
    startMatch(m25);
    for (let f = 0; f < 95; f += 1) stepMatch(m25, idle(), idle());
    m25.p1.hp = 60;
    m25.p2.hp = 50;
    m25.timeLeft = 0.05;
    for (let f = 0; f < 10; f += 1) stepMatch(m25, idle(), idle());
    if (m25.stage.koFlash !== 0) issues.push(`time-up round flared the stage (koFlash=${m25.stage.koFlash})`);
    if (m25.phase !== 'roundEnd' || m25.endKind !== 'time') {
      issues.push(`time-up round did not end on time (phase=${m25.phase} kind=${m25.endKind})`);
    }
    // Versus-splash check: the intro draws ROUND 1 with EMBER VS TIDE
    // beneath it, and the render flags that it did.
    const m26 = createMatch(579);
    stageShot('intro', m26);
    if (m26.phase !== 'intro' || m26.phaseFrame !== 40) {
      issues.push(`intro scene froze in the wrong state (phase=${m26.phase} frame=${m26.phaseFrame})`);
    }
    renderMatch(ctx, m26);
    if (!m26.vsShown) issues.push('versus splash never drew in the intro');
    // Final-round check: one round each, and the decider's intro reads
    // FINAL ROUND instead of ROUND 3 — the scene plays two real rounds
    // to get there.
    const m27 = createMatch(580);
    stageShot('final', m27);
    if (m27.round !== 3 || m27.p1.wins !== 1 || m27.p2.wins !== 1) {
      issues.push(`final scene did not reach a 1-1 decider (round=${m27.round} wins=${m27.p1.wins}-${m27.p2.wins})`);
    }
    if (m27.phase !== 'intro') issues.push(`final scene froze outside the intro (phase=${m27.phase})`);
    renderMatch(ctx, m27);
    if (!m27.finalRoundShown) issues.push('FINAL ROUND banner never drew in the decider');
    if (!m27.vsShown) issues.push('versus splash never drew in the decider');
    // Double-K.O. check: two fireballs landing on the same step drop
    // both fighters, and the round is a draw — no winner, no win banked.
    const m28 = createMatch(581);
    stageShot('doubleko', m28);
    if (m28.phase !== 'roundEnd' || m28.endKind !== 'draw') {
      issues.push(`double K.O. did not end the round in a draw (phase=${m28.phase} kind=${m28.endKind})`);
    }
    if (m28.roundWinner !== null) issues.push(`double K.O. crowned a winner (${m28.roundWinner?.key})`);
    if (m28.p1.wins !== 0 || m28.p2.wins !== 0) {
      issues.push(`double K.O. banked a win (wins=${m28.p1.wins}-${m28.p2.wins})`);
    }
    // A single K.O. still crowns its winner, as before.
    const m28b = createMatch(582);
    stageShot('airkick', m28b);
    if (m28b.endKind !== 'ko' || m28b.roundWinner !== m28b.p1) {
      issues.push(`single K.O. did not crown Ember (kind=${m28b.endKind})`);
    }
    // Pause check: a paused match does not advance — the timer, the
    // fighters and the projectiles all freeze — and unpausing resumes it.
    const m29 = createMatch(583);
    startMatch(m29);
    for (let f = 0; f < 95; f += 1) stepMatch(m29, idle(), idle());
    for (let f = 0; f < 10; f += 1) stepMatch(m29, idle(), idle());
    const timeBefore = m29.timeLeft;
    m29.paused = true;
    for (let f = 0; f < 30; f += 1) stepMatch(m29, idle(), idle());
    if (m29.timeLeft !== timeBefore) issues.push(`paused match kept running (timeLeft=${m29.timeLeft}, was ${timeBefore})`);
    m29.paused = false;
    for (let f = 0; f < 10; f += 1) stepMatch(m29, idle(), idle());
    if (m29.timeLeft >= timeBefore) issues.push('unpaused match did not resume');
    // Scene check: the pause screenshot scene freezes mid-fight with
    // the PAUSED banner drawn over it.
    const m30 = createMatch(584);
    stageShot('pause', m30);
    if (!m30.paused) issues.push('pause scene never paused the match');
    renderMatch(ctx, m30);
    if (!m30.pausedShown) issues.push('PAUSED banner never drew in the pause scene');
    // Match-point check: Ember up 1-0 opens round 2 with MATCH POINT
    // under her health bar — and a fresh match at 0-0 shows none.
    const m31 = createMatch(585);
    stageShot('matchpoint', m31);
    if (m31.round !== 2 || m31.p1.wins !== 1) {
      issues.push(`matchpoint scene did not reach round 2 at 1-0 (round=${m31.round} wins=${m31.p1.wins}-${m31.p2.wins})`);
    }
    renderMatch(ctx, m31);
    if (!m31.matchPointShown) issues.push('MATCH POINT tag never drew at 1-0');
    const m31b = createMatch(586);
    startMatch(m31b);
    for (let f = 0; f < 30; f += 1) stepMatch(m31b, idle(), idle());
    renderMatch(ctx, m31b);
    if (m31b.matchPointShown) issues.push('MATCH POINT tag drew at 0-0');
    // Taunt check: a taunt banks 25 meter and holds the fighter in a
    // raised-arm pose for 40 frames, then releases back to idle.
    const m32 = createMatch(587);
    startMatch(m32);
    for (let f = 0; f < 95; f += 1) stepMatch(m32, idle(), idle());
    for (let f = 0; f < 70; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m32, a, b);
    }
    const tauntMeterBefore = m32.p1.meter;
    for (let f = 0; f < 5; f += 1) {
      const a = idle();
      if (f === 0) a.taunt = true;
      stepMatch(m32, a, idle());
    }
    if (m32.p1.state !== 'taunt') issues.push(`taunt never engaged (state=${m32.p1.state})`);
    if (m32.p1.meter !== tauntMeterBefore + 25) issues.push(`taunt paid the wrong meter (meter=${m32.p1.meter}, expected ${tauntMeterBefore + 25})`);
    for (let f = 0; f < 45; f += 1) stepMatch(m32, idle(), idle());
    if (m32.p1.state !== 'idle') issues.push(`taunt never released (state=${m32.p1.state})`);
    // Scene check: the taunt screenshot scene must end mid-pose with
    // the meter banked and the TAUNT! shout on screen.
    const m33 = createMatch(588);
    stageShot('taunt', m33);
    if (m33.p1.state !== 'taunt') issues.push(`taunt scene froze outside the pose (state=${m33.p1.state})`);
    if (m33.p1.meter < 25) issues.push(`taunt scene banked no meter (meter=${m33.p1.meter})`);
    // Super launch check: firing a super freezes the screen, flashes
    // it gold-white, and shouts SUPER! over the fighter. The meter is
    // staged directly — the check is about the launch, not earning it.
    const m34 = createMatch(589);
    startMatch(m34);
    m34.p1.meter = 100;
    for (let f = 0; f < 95; f += 1) stepMatch(m34, idle(), idle());
    for (let f = 0; f < 40; f += 1) {
      const a = idle(); a.right = true;
      const b = idle(); b.left = true;
      stepMatch(m34, a, b);
    }
    for (let f = 0; f < 20 && m34.bolts.length === 0; f += 1) {
      const a = idle();
      if (f === 0) a.bolt = true;
      stepMatch(m34, a, idle());
    }
    if (m34.bolts.length === 0) issues.push('super never fired for the launch check');
    else if (!m34.bolts[0].isSuper) issues.push('launch check fired a normal bolt, not a super');
    else {
      if (m34.effects.flashValue <= 0) issues.push(`super launch did not flash (flashValue=${m34.effects.flashValue})`);
      if (m34.effects.hitstopFrames <= 0) issues.push('super launch did not freeze the screen');
      const shouted = m34.effects.texts.some((t) => t.text === 'SUPER!');
      if (!shouted) issues.push('super launch did not shout SUPER!');
    }
    // Scene check: the super-flash scene freezes 3 frames after the
    // launch, with the flash still bright and the bolt just out.
    const m35 = createMatch(590);
    stageShot('superflash', m35);
    if (m35.bolts.length === 0) issues.push('superflash scene has no bolt');
    if (m35.effects.flashValue <= 0) issues.push('superflash scene froze after the flash faded');
    // PERFECT check: a round won without taking any damage is flagged
    // PERFECT and carries a full meter into the next round.
    const m36 = createMatch(591);
    startMatch(m36);
    for (let f = 0; f < 95; f += 1) stepMatch(m36, idle(), idle());
    m36.p2.hp = 1;
    let ko = false;
    for (let f = 0; f < 600 && !ko; f += 1) {
      if (m36.phase === 'roundEnd') { ko = true; break; }
      const a = idle(); const b = idle();
      if (m36.p2.x - m36.p1.x > 60) a.right = true;
      else a.jab = true;
      stepMatch(m36, a, b);
    }
    if (!ko) issues.push('perfect check never reached a KO');
    else {
      if (!m36.perfect) issues.push('flawless round was not flagged PERFECT');
      if (m36.roundWinner !== m36.p1) issues.push('perfect check winner was not p1');
      for (let f = 0; f < 300 && !(m36.round === 2 && m36.phase === 'fight'); f += 1) stepMatch(m36, idle(), idle());
      if (m36.p1.meter !== 100) issues.push(`perfect did not carry a full meter (meter=${m36.p1.meter})`);
    }
    // Scene check: the perfect scene freezes in roundEnd with the
    // PERFECT! banner up and the winner untouched.
    const m37 = createMatch(592);
    stageShot('perfect', m37);
    if (m37.phase !== 'roundEnd') issues.push(`perfect scene did not reach roundEnd (phase=${m37.phase})`);
    if (!m37.perfect) issues.push('perfect scene KO was not flawless');
    // First blood check: the first clean hit of the round shouts FIRST
    // BLOOD! and banks 5 meter for the hitter — and only the first hit.
    // A jab pays 7 meter on a hit, so the first jab lands at 12.
    const m38 = createMatch(593);
    startMatch(m38);
    for (let f = 0; f < 95; f += 1) stepMatch(m38, idle(), idle());
    let fb = false;
    for (let f = 0; f < 600 && !fb; f += 1) {
      const a = idle(); const b = idle();
      if (m38.p2.x - m38.p1.x > 60) a.right = true;
      else a.jab = true;
      stepMatch(m38, a, b);
      if (m38.firstBlood) fb = true;
    }
    if (!fb) issues.push('first blood never landed');
    else {
      if (m38.p1.meter !== 12) issues.push(`first blood paid the wrong meter (meter=${m38.p1.meter}, expected 12)`);
      const shouted = m38.effects.texts.some((t) => t.text === 'FIRST BLOOD!');
      if (!shouted) issues.push('first blood did not shout FIRST BLOOD!');
      // A second clean hit must not pay first blood again: +7 hit
      // meter only, taking the meter from 12 to 19.
      for (let f = 0; f < 120 && m38.p1.meter < 19; f += 1) {
        const a = idle(); a.jab = true;
        stepMatch(m38, a, idle());
      }
      if (m38.p1.meter !== 19) issues.push(`second hit paid first blood again (meter=${m38.p1.meter}, expected 19)`);
    }
    // Scene check: the first-blood scene freezes just after the shout,
    // with the first blood flagged and the meter banked.
    const m39 = createMatch(594);
    stageShot('firstblood', m39);
    if (!m39.firstBlood) issues.push('firstblood scene landed no first blood');
    if (m39.p1.meter < 12) issues.push(`firstblood scene banked no meter (meter=${m39.p1.meter})`);
    // Timer danger check: crossing 10 seconds left fires the warning
    // once, with the shout on screen.
    const m40 = createMatch(595);
    startMatch(m40);
    for (let f = 0; f < 95; f += 1) stepMatch(m40, idle(), idle());
    m40.timeLeft = 10.5;
    for (let f = 0; f < 40; f += 1) stepMatch(m40, idle(), idle());
    if (!m40.tenSecondWarned) issues.push('10-second warning never fired');
    if (m40.timeLeft > 10) issues.push(`timer did not cross 10 (timeLeft=${m40.timeLeft})`);
    const warned = m40.effects.texts.some((t) => t.text === 'FINAL 10 SECONDS!');
    if (!warned) issues.push('FINAL 10 SECONDS! never shouted');
    // Scene check: the timer-danger scene freezes mid-fight with the
    // clock under 10 and the warning already fired.
    const m41 = createMatch(596);
    stageShot('timerdanger', m41);
    if (m41.phase !== 'fight') issues.push(`timerdanger scene left the fight (phase=${m41.phase})`);
    if (!m41.tenSecondWarned) issues.push('timerdanger scene never fired the warning');
    if (m41.timeLeft > 10) issues.push(`timerdanger scene clock above 10 (timeLeft=${m41.timeLeft})`);
    // Rematch check: the winner's screen offers R as well as Enter,
    // and the hint is drawn on the match-end screen. (The key itself
    // shares advance() with Enter, so it is the same guarded path:
    // title or matchEnd past 60 frames only.)
    const m42 = createMatch(597);
    stageShot('win', m42);
    if (m42.phase !== 'matchEnd') issues.push(`win scene did not reach matchEnd (phase=${m42.phase})`);
    renderMatch(ctx, m42);
    if (!m42.rematchHintShown) issues.push('winner screen never offered the R rematch key');
    // Wall splat check: a heavy kick on a fighter pinned against the
    // wall sticks them there — extra stun, a shout, and a counter.
    const m43 = createMatch(598);
    startMatch(m43);
    for (let f = 0; f < 95; f += 1) stepMatch(m43, idle(), idle());
    m43.p2.x = ARENA.right - 2;
    let splat = false;
    for (let f = 0; f < 600 && !splat; f += 1) {
      const a = idle(); const b = idle();
      if (m43.p2.x - m43.p1.x > 130) a.right = true;
      else a.kick = true;
      stepMatch(m43, a, b);
      if (m43.wallSplats > 0) splat = true;
    }
    if (!splat) issues.push('wall splat never triggered');
    else {
      if (m43.p2.hitstun < 30) issues.push(`wall splat did not extend the stun (hitstun=${m43.p2.hitstun})`);
      const shouted = m43.effects.texts.some((t) => t.text === 'WALL SPLAT!');
      if (!shouted) issues.push('wall splat did not shout WALL SPLAT!');
    }
    // Scene check: the wall-splat scene freezes just after the splat,
    // with the counter at 1 and the shout on screen.
    const m44 = createMatch(599);
    stageShot('wallsplat', m44);
    if (m44.wallSplats === 0) issues.push('wallsplat scene triggered no splat');
    // Double jump check: a second jump in the air is allowed once per
    // airtime, slightly weaker than the first, and no third jump — and
    // landing resets the count.
    const m45 = createMatch(600);
    startMatch(m45);
    for (let f = 0; f < 95; f += 1) stepMatch(m45, idle(), idle());
    const dj0 = idle(); dj0.jump = true;
    stepMatch(m45, dj0, idle());
    if (m45.p1.jumpsUsed !== 1) issues.push(`first jump did not count (jumpsUsed=${m45.p1.jumpsUsed})`);
    for (let f = 0; f < 15; f += 1) stepMatch(m45, idle(), idle());
    const dj1 = idle(); dj1.jump = true;
    stepMatch(m45, dj1, idle());
    if (m45.p1.jumpsUsed !== 2) issues.push(`double jump did not count (jumpsUsed=${m45.p1.jumpsUsed})`);
    if (m45.p1.vy >= 0) issues.push(`double jump did not go up (vy=${m45.p1.vy})`);
    for (let f = 0; f < 5; f += 1) stepMatch(m45, idle(), idle());
    const vyBeforeThird = m45.p1.vy;
    const dj2 = idle(); dj2.jump = true;
    stepMatch(m45, dj2, idle());
    if (m45.p1.jumpsUsed !== 2) issues.push(`third jump was allowed (jumpsUsed=${m45.p1.jumpsUsed})`);
    if (m45.p1.vy < vyBeforeThird) issues.push('third jump changed the velocity');
    for (let f = 0; f < 300 && !m45.p1.onGround; f += 1) stepMatch(m45, idle(), idle());
    if (m45.p1.jumpsUsed !== 0) issues.push(`landing did not reset the jump count (jumpsUsed=${m45.p1.jumpsUsed})`);
    // Scene check: the double-jump scene freezes mid-dive with the
    // air kick out and both jumps spent.
    const m46 = createMatch(601);
    stageShot('doublejump', m46);
    if (!(m46.p1.state === 'attack' && m46.p1.attack === 'airkick')) issues.push(`doublejump scene froze outside the dive (state=${m46.p1.state} attack=${m46.p1.attack})`);
    if (m46.p1.jumpsUsed !== 2) issues.push(`doublejump scene spent the wrong jump count (jumpsUsed=${m46.p1.jumpsUsed})`);
    // Win quote check: the winner's screen draws a quote that fits
    // the winner — Ember's fire or Tide's current.
    const m47 = createMatch(602);
    stageShot('win', m47);
    if (m47.phase !== 'matchEnd') issues.push(`win scene did not reach matchEnd (phase=${m47.phase})`);
    renderMatch(ctx, m47);
    if (!m47.winQuoteShown) issues.push('winner screen never drew the win quote');
    // Comeback check: a round won while raging is flagged COMEBACK —
    // and it is not a PERFECT, since the winner was hurt.
    const m48 = createMatch(603);
    startMatch(m48);
    for (let f = 0; f < 95; f += 1) stepMatch(m48, idle(), idle());
    m48.p1.hp = 20;
    m48.p2.hp = 1;
    let cko = false;
    for (let f = 0; f < 600 && !cko; f += 1) {
      if (m48.phase === 'roundEnd') { cko = true; break; }
      const a = idle(); const b = idle();
      if (m48.p2.x - m48.p1.x > 60) a.right = true;
      else a.jab = true;
      stepMatch(m48, a, b);
    }
    if (!cko) issues.push('comeback check never reached a KO');
    else {
      if (!m48.comeback) issues.push('raging round win was not flagged COMEBACK');
      if (m48.perfect) issues.push('hurt round win was wrongly flagged PERFECT');
      if (m48.roundWinner !== m48.p1) issues.push('comeback check winner was not p1');
    }
    // Scene check: the comeback scene freezes in roundEnd with the
    // comeback flagged and Ember still raging.
    const m49 = createMatch(604);
    stageShot('comeback', m49);
    if (m49.phase !== 'roundEnd') issues.push(`comeback scene did not reach roundEnd (phase=${m49.phase})`);
    if (!m49.comeback) issues.push('comeback scene KO was not a comeback');
    renderMatch(ctx, match);
  } catch (err) {
    issues.push(`exception: ${err && err.message ? err.message : String(err)}`);
  }
  return {
    ok: issues.length === 0,
    issues,
    phase: match.phase,
    round: match.round,
    p1hp: match.p1.hp,
    p2hp: match.p2.hp,
    hitsLanded: match.hitsLanded,
    boltsFired: match.boltsFired,
    timeLeft: Math.round(match.timeLeft * 10) / 10,
  };
}
