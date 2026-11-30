// The match: its phases (title, intro, fight, round end, match end), the
// round timer, projectiles, and the single step that advances everything.
// main.js wires this to the browser; shots.js drives it script-first.
import { BOLT, CLASH, FIRST_BLOOD, GROUND_Y, MATCH, MOVES, RAGE, STEP, SUPER_BOLT, TIDE_WAVE, VIEW, WIN_QUOTES } from './config.js';
import { drawFighter, Fighter } from './fighter.js';
import { Effects } from './effects.js';
import { Stage } from './stage.js';
import { banner, drawHud, drawMatchStats } from './hud.js';
import { sfx } from './audio.js';

export function createMatch(seed = 1234) {
  const p1 = new Fighter('ember', 380, 1);
  const p2 = new Fighter('tide', 900, -1);
  return {
    p1, p2,
    phase: 'title',
    phaseFrame: 0,
    round: 1,
    timeLeft: MATCH.roundSeconds,
    winner: null,
    roundWinner: null,
    endKind: null,
    bolts: [],
    effects: new Effects(seed),
    stage: new Stage(seed),
    time: 0,
    hitsLanded: 0,
    boltsFired: 0,
    clashes: 0,
    parries: 0,
    throws: 0,
    guardBreaks: 0,
    wallSplats: 0,
    // Sudden death: a tied timer drops both fighters to 1 hp and the
    // next clean hit takes the round, instead of a draw.
    suddenDeath: false,
    suddenFrame: 0,
    // Pause: P freezes the match mid-action; the loop keeps rendering.
    paused: false,
    // Set when the PAUSED banner has been drawn.
    pausedShown: false,
    // Set when the versus splash has been drawn this round.
    vsShown: false,
    // Set when the FINAL ROUND banner has been drawn.
    finalRoundShown: false,
    // Set when the MATCH POINT tag has been drawn under a health bar.
    matchPointShown: false,
    // Set when the winner's screen has offered the R rematch key.
    rematchHintShown: false,
    // Set when the winner's quote has been drawn on the match-end screen.
    winQuoteShown: false,
    // First blood: the first clean hit of the round. Reset each round.
    firstBlood: false,
    // Timer danger: the 10-second warning fires once per round, when
    // the clock crosses 10 seconds left.
    tenSecondWarned: false,
    // PERFECT: the round's winner took no damage at all. perfectWinner
    // carries a full meter into the next round as the crowd's reward.
    perfect: false,
    perfectWinner: null,
    // COMEBACK: the round's winner was raging (last quarter of health)
    // when they took the round — the low-health fighter clawed it back.
    comeback: false,
  };
}

function fxFor(match) {
  const fx = match.effects;
  return {
    spark: (x, y, color, n) => fx.spark(x, y, color, n),
    burst: (x, y, color, n) => fx.burst(x, y, color, n),
    dust: (x, y, n) => fx.dust(x, y, n),
    trail: (x, y, color) => fx.trail(x, y, color),
    floatText: (x, y, text, color) => fx.floatText(x, y, text, color),
    hitstop: (frames) => fx.hitstop(frames),
    shake: (amount) => fx.shake(amount),
    flash: () => fx.flash(),
    parry: () => { match.parries += 1; },
    thrown: () => { match.throws += 1; },
    guardbreak: () => { match.guardBreaks += 1; },
    wallsplat: () => { match.wallSplats += 1; },
    // Strikes count as landed hits too, so the stats panel's HITS is
    // every blow that connected — not just the fireballs stepBolts sees.
    hitLanded: () => { match.hitsLanded += 1; },
    // First blood: the first clean hit of the round shouts over the
    // victim and banks a small meter bonus for the hitter — once per
    // round, and only for a real hit, never a blocked blow.
    firstBlood: (attacker, x, y) => {
      if (match.firstBlood) return;
      match.firstBlood = true;
      attacker.meter = Math.min(100, attacker.meter + FIRST_BLOOD.meterGain);
      fx.floatText(x, y - 220, 'FIRST BLOOD!', '#ff5340');
      sfx.clash();
    },
    sound: (name) => { if (sfx[name]) sfx[name](); },
    bolt: (owner, x, y, isSuper, kind) => {
      // Tide's super is a tidal wave: it rolls along the ground instead
      // of flying, so it is jumped over, not ducked under. Everything
      // else is a bolt through the air; a full-meter one is an inferno
      // bolt: bigger, faster, hotter.
      // A raging fighter's fire burns hotter: their bolts and waves hit
      // 50% harder too, so the comeback reaches across the screen.
      const rageMul = owner.raging ? RAGE.damageMul : 1;
      if (isSuper && kind === 'wave') {
        match.bolts.push({
          x, y: GROUND_Y - 30,
          vx: owner.facing * TIDE_WAVE.speed,
          owner, life: BOLT.life, isWave: true,
          radius: TIDE_WAVE.radius, damage: Math.round(TIDE_WAVE.damage * rageMul), isSuper: true,
        });
        match.boltsFired += 1;
        return;
      }
      const spec = isSuper ? SUPER_BOLT : BOLT;
      // BOLT carries no damage of its own: the move table's 8 is the
      // plain fireball's damage (takeHit's ?? fallback reads it). Keep
      // that fallback: rounding undefined would poison the hit to NaN.
      const boltDamage = Math.round((spec.damage ?? MOVES.bolt.damage) * rageMul);
      match.bolts.push({
        x, y,
        vx: owner.facing * (isSuper ? SUPER_BOLT.speed : BOLT.speed),
        owner, life: BOLT.life,
        radius: spec.radius, damage: boltDamage, isSuper: !!isSuper,
      });
      match.boltsFired += 1;
    },
  };
}

export function startMatch(match) {
  match.round = 1;
  match.p1.wins = 0;
  match.p2.wins = 0;
  // Match stats start at zero and run for the whole match, across rounds.
  match.p1.dmgDealt = 0;
  match.p1.maxCombo = 0;
  match.p2.dmgDealt = 0;
  match.p2.maxCombo = 0;
  startRound(match);
}

export function startRound(match) {
  match.p1.reset(380, 1);
  match.p2.reset(900, -1);
  match.bolts = [];
  match.timeLeft = MATCH.roundSeconds;
  match.suddenDeath = false;
  match.suddenFrame = 0;
  match.phase = 'intro';
  match.phaseFrame = 0;
  match.roundWinner = null;
  match.endKind = null;
  match.perfect = false;
  match.firstBlood = false;
  match.tenSecondWarned = false;
  match.comeback = false;
  // A PERFECT in the last round carries a full meter into this one —
  // the crowd's roar, banked. Spent once: the next round starts clean.
  if (match.perfectWinner) {
    match.perfectWinner.meter = 100;
    match.perfectWinner = null;
  }
}

function endRound(match, winner, kind) {
  match.roundWinner = winner;
  match.endKind = kind;
  match.phase = 'roundEnd';
  match.phaseFrame = 0;
  // A K.O. flares the sunset: the stage itself answers the finish.
  if (kind === 'ko') match.stage.koFlash = 1;
  if (winner) {
    winner.wins += 1;
    if (winner.state !== 'ko') { winner.state = 'win'; winner.stateFrame = 0; }
    sfx.ko();
    const loser = winner === match.p1 ? match.p2 : match.p1;
    match.effects.burst(loser.x, loser.y - 90, '#ffe066', 26);
    match.effects.shake(10);
    match.effects.flash();
    // A flawless round: the winner took no damage at all — PERFECT,
    // and the crowd's roar carries a full meter into the next round.
    if (kind === 'ko' && winner.hp === 100) {
      match.perfect = true;
      match.perfectWinner = winner;
    }
    // A comeback: the winner was raging when they took the round — the
    // low-health fighter clawed it back from the brink.
    if (kind === 'ko' && winner.raging) {
      match.comeback = true;
    }
  }
}

function stepFighters(match, input1, input2, fx) {
  const { p1, p2 } = match;
  // Face each other while both standing.
  if (p1.state !== 'ko' && p2.state !== 'ko' && p1.onGround && p2.onGround) {
    p1.facing = p2.x >= p1.x ? 1 : -1;
    p2.facing = p1.x >= p2.x ? 1 : -1;
  }
  p1.update(input1, p2, fx);
  p2.update(input2, p1, fx);
}

function stepBolts(match, fx) {
  const { p1, p2 } = match;
  for (let i = match.bolts.length - 1; i >= 0; i -= 1) {
    // A clash below splices two bolts at once, so an index this loop
    // still means to visit can already be gone — skip it, don't crash.
    const b = match.bolts[i];
    if (!b) continue;
    b.x += b.vx;
    b.life -= 1;
    if (b.isWave) {
      fx.trail(b.x, b.y, '#8fd8ff');
      // A wave rolls along the ground: it only catches a fighter still
      // standing on it. Jump it and it passes underneath, harmless.
      const foe = b.owner === p1 ? p2 : p1;
      const hit = foe.alive && foe.state !== 'ko' && foe.onGround
        && Math.abs(b.x - foe.x) < 34 + b.radius;
      if (hit) {
        const before = foe.hp;
        foe.takeHit(MOVES.bolt, b.x, fx, b.damage);
        if (foe.hp < before) { match.hitsLanded += 1; fx.firstBlood(b.owner, foe.x, foe.y); }
        b.owner.dmgDealt += before - foe.hp;
        fx.hitstop(MOVES.bolt.hitstop);
        fx.shake(4);
        match.bolts.splice(i, 1);
        continue;
      }
      if (b.life <= 0 || b.x < -40 || b.x > VIEW.width + 40) match.bolts.splice(i, 1);
      continue;
    }
    fx.trail(b.x, b.y, b.owner.key === 'ember' ? '#ff9a3c' : '#5ec8ff');
    const foe = b.owner === p1 ? p2 : p1;
    const hit = foe.alive && foe.state !== 'ko'
      && Math.abs(b.x - foe.x) < 34 + b.radius
      && b.y > foe.hurtTop - 10 && b.y < foe.y + 10;
    if (hit) {
      const before = foe.hp;
      foe.takeHit(MOVES.bolt, b.x, fx, b.damage);
      if (foe.hp < before) { match.hitsLanded += 1; fx.firstBlood(b.owner, foe.x, foe.y); }
      b.owner.dmgDealt += before - foe.hp;
      fx.hitstop(MOVES.bolt.hitstop);
      fx.shake(4);
      match.bolts.splice(i, 1);
      continue;
    }
    let clashed = false;
    for (let j = match.bolts.length - 1; j >= 0; j -= 1) {
      if (j === i) continue;
      const other = match.bolts[j];
      // Waves never clash: a bolt flies over the crest, it does not meet it.
      if (other.isWave) continue;
      if (other.owner !== b.owner && Math.abs(other.x - b.x) < b.radius + other.radius) {
        // Fireball clash: the bolts cancel mid-air in a gold-white burst
        // with a shout, a freeze and a shake — and both fighters bank
        // meter, so a fireball war feeds the super instead of stalling.
        const cx = (b.x + other.x) / 2;
        fx.burst(cx, b.y, '#ffffff', CLASH.whiteBurst);
        fx.burst(cx, b.y, '#ffd23e', CLASH.goldBurst);
        fx.floatText(cx, b.y - 60, 'CLASH!', '#ffd23e');
        fx.hitstop(CLASH.hitstop);
        fx.shake(CLASH.shake);
        fx.sound('clash');
        match.p1.meter = Math.min(100, match.p1.meter + CLASH.meterGain);
        match.p2.meter = Math.min(100, match.p2.meter + CLASH.meterGain);
        match.clashes += 1;
        match.bolts.splice(Math.max(i, j), 1);
        match.bolts.splice(Math.min(i, j), 1);
        clashed = true;
        break;
      }
    }
    if (clashed) continue;
    if (b.life <= 0 || b.x < -40 || b.x > VIEW.width + 40) match.bolts.splice(i, 1);
  }
}

// One fixed 1/60 s step. `input1`/`input2` are edge-triggered for this frame.
export function stepMatch(match, input1, input2) {
  // Paused: nothing advances — not the timer, not the fighters, not the
  // projectiles. The renderer still draws the frozen frame + PAUSED.
  if (match.paused) return;
  match.time += 1;
  const fx = fxFor(match);
  const frozen = match.effects.hitstopFrames > 0;

  if (match.phase === 'intro') {
    match.phaseFrame += 1;
    if (match.phaseFrame >= MATCH.introFrames) {
      match.phase = 'fight';
      match.phaseFrame = 0;
      sfx.round();
    }
  } else if (match.phase === 'fight') {
    if (match.suddenDeath) match.suddenFrame += 1;
    if (!frozen) {
      match.timeLeft -= STEP;
      stepFighters(match, input1, input2, fx);
      stepBolts(match, fx);
    }
    // The last ten seconds: a one-time shout and a pulsing red clock,
    // so both players feel the round running out — not just see a small
    // number tick down. Sudden death has its own clock (0), so it is
    // excluded here.
    if (match.timeLeft <= 10 && match.timeLeft > 0 && !match.tenSecondWarned && !match.suddenDeath) {
      match.tenSecondWarned = true;
      fx.floatText(VIEW.width / 2, 190, 'FINAL 10 SECONDS!', '#ff5340');
      fx.sound('clash');
    }
    const { p1, p2 } = match;
    if (!p1.alive || !p2.alive) {
      // Both fighters down on the same blow: a DOUBLE K.O., and the
      // round is a draw — nobody takes it, nobody banks a win.
      if (!p1.alive && !p2.alive) endRound(match, null, 'draw');
      else endRound(match, p1.alive ? p1 : p2, 'ko');
    } else if (match.timeLeft <= 0) {
      match.timeLeft = 0;
      if (p1.hp === p2.hp && !match.suddenDeath) {
        // Sudden death: a tied timer does not end the round — both
        // fighters drop to 1 hp and the next clean hit takes it. A
        // blocked blow still only chips, so it cannot steal the round.
        match.suddenDeath = true;
        match.suddenFrame = 0;
        match.p1.hp = 1;
        match.p2.hp = 1;
        fx.floatText(VIEW.width / 2, 190, 'SUDDEN DEATH!', '#ff5340');
        fx.burst(VIEW.width / 2, 300, '#ff5340', 18);
        fx.hitstop(6);
        fx.shake(6);
        fx.sound('clash');
      } else if (!match.suddenDeath) {
        if (p1.hp === p2.hp) endRound(match, null, 'draw');
        else endRound(match, p1.hp > p2.hp ? p1 : p2, 'time');
      }
      // In sudden death the clock stays at 0 and the fight goes on.
    }
  } else if (match.phase === 'roundEnd') {
    match.phaseFrame += 1;
    if (!frozen) stepBolts(match, fx);
    if (match.phaseFrame >= MATCH.koFrames) {
      const winner = match.roundWinner;
      if (winner && winner.wins >= MATCH.roundsToWin) {
        match.winner = winner;
        match.phase = 'matchEnd';
        match.phaseFrame = 0;
      } else {
        match.round += 1;
        startRound(match);
      }
    }
  } else if (match.phase === 'matchEnd') {
    match.phaseFrame += 1;
  }

  // Chip damage eases toward real health; the stage and particles run on.
  for (const f of [match.p1, match.p2]) {
    if (f.chip === undefined) f.chip = f.hp;
    f.chip += (f.hp - f.chip) * 0.06;
    if (Math.abs(f.chip - f.hp) < 0.2) f.chip = f.hp;
  }
  match.effects.update();
  match.stage.update();
}

export function renderMatch(ctx, match) {
  const shake = match.effects.shakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);
  match.stage.draw(ctx, match.time);
  // Projectiles fly behind the fighters' fists but above the stage.
  for (const b of match.bolts) {
    if (b.isWave) {
      // A tidal wave: a rolling blue crest with white foam on top.
      ctx.fillStyle = 'rgba(63, 169, 245, 0.30)';
      ctx.beginPath();
      ctx.ellipse(b.x, GROUND_Y - 22, b.radius + 16, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = TIDE_WAVE.color;
      ctx.beginPath();
      ctx.ellipse(b.x, GROUND_Y - 26, b.radius, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x - 14, GROUND_Y - 44, 9, 0, Math.PI * 2);
      ctx.arc(b.x + 4, GROUND_Y - 50, 11, 0, Math.PI * 2);
      ctx.arc(b.x + 20, GROUND_Y - 42, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = TIDE_WAVE.core;
      ctx.beginPath();
      ctx.ellipse(b.x, GROUND_Y - 18, b.radius - 8, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const color = b.isSuper ? SUPER_BOLT.color : b.owner.key === 'ember' ? '#ff8c2e' : '#3fb7ff';
    if (b.isSuper) {
      ctx.fillStyle = 'rgba(255, 210, 62, 0.25)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.isSuper ? SUPER_BOLT.core : '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFighter(ctx, match.p1, match.time);
  drawFighter(ctx, match.p2, match.time);
  match.effects.draw(ctx);
  ctx.restore();

  drawHud(ctx, match);

  // Sudden death, announced: for a second and a half the banner says
  // the next hit wins, while both health bars sit at a sliver.
  if (match.phase === 'fight' && match.suddenDeath && match.suddenFrame < 90) {
    banner(ctx, 'SUDDEN DEATH', 'NEXT HIT WINS', Math.min(1, match.suddenFrame / 30), '#ff5340');
  }

  // Paused: the match is frozen mid-action under a PAUSED banner.
  if (match.paused) {
    banner(ctx, 'PAUSED', 'Press P to resume', 1, '#ffe9a8');
    match.pausedShown = true;
  }

  if (match.phase === 'title') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 92px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(20,6,16,0.9)';
    ctx.strokeText('EMBER vs TIDE', VIEW.width / 2, 250);
    const grad = ctx.createLinearGradient(380, 180, 900, 250);
    grad.addColorStop(0, '#ff7a3c');
    grad.addColorStop(0.5, '#ffe9a8');
    grad.addColorStop(1, '#3fa9f5');
    ctx.fillStyle = grad;
    ctx.fillText('EMBER vs TIDE', VIEW.width / 2, 250);
    ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText('A two-player fighting game on one keyboard', VIEW.width / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('A two-player fighting game on one keyboard', VIEW.width / 2, 300);
    ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('FIRST TO 2 ROUNDS WINS THE MATCH', VIEW.width / 2, 340);
    ctx.fillStyle = '#d6f6ff';
    ctx.fillText('FIREBALLS CLASH MID-AIR — BOTH FIGHTERS GAIN METER', VIEW.width / 2, 366);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText("EACH SUPER IS DIFFERENT — EMBER'S BOLT, TIDE'S WAVE (JUMP IT!)", VIEW.width / 2, 392);
    ctx.fillStyle = '#d6f6ff';
    ctx.fillText('JUMP IN WITH A KICK — STEER YOUR JUMP IN THE AIR', VIEW.width / 2, 418);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('THROWS BEAT BLOCKS — STRIKES BEAT THROWS', VIEW.width / 2, 444);
    ctx.fillStyle = '#ff8a7a';
    ctx.fillText('LOW HEALTH WAKES RAGE — HARDER HITS, FASTER METER', VIEW.width / 2, 470);
    ctx.fillStyle = '#d6f6ff';
    ctx.fillText('TIED TIMER? SUDDEN DEATH — NEXT HIT WINS', VIEW.width / 2, 496);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('BLOCK IN THE AIR TO STOP A JUMP-IN', VIEW.width / 2, 522);
    const blink = 0.6 + 0.4 * Math.sin(match.time * 0.12);
    ctx.globalAlpha = blink;
    ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('PRESS ENTER OR CLICK TO FIGHT', VIEW.width / 2, 556);
    ctx.globalAlpha = 1;
  } else if (match.phase === 'intro') {
    if (match.phaseFrame < MATCH.fightFrames) {
      // The decider gets its own name: one round each, and the next
      // round takes the match — FINAL ROUND, not ROUND 3.
      const finalRound = match.p1.wins === 1 && match.p2.wins === 1;
      banner(ctx, finalRound ? 'FINAL ROUND' : `ROUND ${match.round}`, null, match.phaseFrame / MATCH.fightFrames);
      if (finalRound) match.finalRoundShown = true;
      // Versus splash: the two names face off under the round banner,
      // so every round opens on the match-up, not just a number.
      ctx.textAlign = 'center';
      ctx.font = 'bold 46px "Trebuchet MS", sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(20,6,16,0.85)';
      ctx.strokeText('EMBER', VIEW.width / 2 - 230, 400);
      ctx.fillStyle = '#ff7a3c';
      ctx.fillText('EMBER', VIEW.width / 2 - 230, 400);
      ctx.strokeText('TIDE', VIEW.width / 2 + 230, 400);
      ctx.fillStyle = '#3fa9f5';
      ctx.fillText('TIDE', VIEW.width / 2 + 230, 400);
      ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText('VS', VIEW.width / 2, 396);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText('VS', VIEW.width / 2, 396);
      match.vsShown = true;
    } else {
      banner(ctx, 'FIGHT!', null, (match.phaseFrame - MATCH.fightFrames) / (MATCH.introFrames - MATCH.fightFrames), '#ffd23e');
    }
  } else if (match.phase === 'roundEnd') {
    const progress = Math.min(1, match.phaseFrame / 30);
    if (match.endKind === 'draw') banner(ctx, 'DRAW', 'No one takes the round', progress);
    else if (match.endKind === 'time') banner(ctx, 'TIME UP', `${match.roundWinner.spec.name} takes the round`, progress, '#ffd23e');
    else if (match.perfect) banner(ctx, 'PERFECT!', `${match.roundWinner.spec.name} takes the round — untouched!`, progress, '#ffd23e');
    else if (match.comeback) banner(ctx, 'COMEBACK!', `${match.roundWinner.spec.name} takes the round — from the brink!`, progress, '#ff5340');
    else banner(ctx, 'K.O.!', `${match.roundWinner.spec.name} takes the round`, progress, '#ff5340');
  } else if (match.phase === 'matchEnd') {
    const w = match.winner;
    banner(ctx, `${w.spec.name} WINS!`, `${w.spec.title} · Press Enter or R to play again`, Math.min(1, match.phaseFrame / 30), '#ffd23e');
    match.rematchHintShown = true;
    // The match's story in numbers: who dealt what, whose best combo,
    // and how the whole match played out.
    drawMatchStats(ctx, match);
    // The winner gets the last word: a line that fits the fighter,
    // picked by the round count so it is deterministic.
    const quote = WIN_QUOTES[w.key][(match.round - 1) % WIN_QUOTES[w.key].length];
    ctx.font = 'italic bold 24px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`"${quote}"`, VIEW.width / 2, 592);
    match.winQuoteShown = true;
  }

  // KO flash: a white blink over everything, fading fast.
  if (match.effects.flashValue > 0) {
    ctx.fillStyle = `rgba(255, 244, 214, ${match.effects.flashValue * 0.45})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

export { GROUND_Y };
