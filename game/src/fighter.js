// One fighter: its state machine (idle, walk, jump, attack, block, hit, KO),
// its physics, its moves, and its procedurally drawn body. Two fighters share
// this class; their palettes and silhouettes come from config.js.
import { ARENA, BOLT, COMBO_WINDOW, COUNTER, DOUBLE_JUMP, FIGHTERS, GROUND_Y, GUARD, MOVES, PARRY, PHYSICS, RAGE, SUPER_BOLT, TAUNT, WALL_SPLAT } from './config.js';

const BODY_H = 150;
const HALF_W = 26;

export class Fighter {
  constructor(key, x, facing) {
    this.key = key;
    this.spec = FIGHTERS[key];
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = 100;
    this.meter = 0;
    this.wins = 0;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attack = null;
    this.attackHasHit = false;
    this.onGround = true;
    this.walkPhase = 0;
    this.blockFrame = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.raged = false;
    // A combo's running damage total, told once the combo ends.
    this.comboDamage = 0;
    this.comboShown = false;
    // Guard break: blocked strikes pile up on the guard — five inside a
    // short window shatter it, and the chain fades if the pressure stops.
    this.blockChain = 0;
    this.blockChainTimer = 0;
    // Match stats: damage actually dealt and best combo of the match.
    // They live on the fighter for the whole match: reset() leaves them
    // alone and startMatch zeroes them, so the winner's screen can tell
    // the match's story across both rounds.
    this.dmgDealt = 0;
    this.maxCombo = 0;
  }

  reset(x, facing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = 100;
    this.meter = 0;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attack = null;
    this.attackHasHit = false;
    this.onGround = true;
    this.blockFrame = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.raged = false;
    this.comboDamage = 0;
    this.jumpsUsed = 0;
    this.comboShown = false;
    this.blockChain = 0;
    this.blockChainTimer = 0;
  }

  // A combo's story, told once it ends: how many hits it held and how
  // much damage it dealt — then the count resets for the next one.
  endCombo(fx) {
    if (this.combo >= 2 && this.comboDamage > 0) {
      fx.floatText(this.x, this.y - 240, `${this.combo} HITS · ${this.comboDamage} DMG`, '#ffd23e');
      this.comboShown = true;
    }
    this.combo = 0;
    this.comboTimer = 0;
    this.comboDamage = 0;
  }

  // Rage: down to the last quarter of health, the fighter hits 50%
  // harder and builds meter twice as fast — the comeback mechanic.
  get raging() { return this.hp > 0 && this.hp <= RAGE.hpBelow; }

  get blocking() { return this.state === 'block'; }
  get alive() { return this.hp > 0; }
  get front() { return this.x + this.facing * HALF_W; }
  get hurtTop() { return this.y - BODY_H; }

  // Taunt: hold still and mock the foe — the crowd banks meter for it,
  // but the pose leaves the fighter wide open for 40 frames. Swagger
  // with a price: a taunt at the wrong moment is a free hit.
  startTaunt(fx) {
    this.state = 'taunt';
    this.stateFrame = 0;
    this.meter = Math.min(100, this.meter + TAUNT.meterGain);
    fx.burst(this.x, this.y - 130, '#ffd23e', 10);
    fx.floatText(this.x, this.y - 195, 'TAUNT!', '#ffd23e');
    fx.sound('clash');
    return true;
  }

  startAttack(name, fx) {
    if (name === 'bolt') {
      // A full meter turns the fireball into the fighter's own super: it
      // spends the whole meter, so it is a commitment, not a free upgrade.
      // Ember's super is an inferno bolt through the air; Tide's is a
      // tidal wave along the ground — opposite answers required.
      if (this.meter >= SUPER_BOLT.cost) {
        this.meter -= SUPER_BOLT.cost;
        this.superBolt = true;
        this.superKind = this.key === 'tide' ? 'wave' : 'bolt';
      } else if (this.meter < MOVES.bolt.cost) {
        return false;
      } else {
        this.meter -= MOVES.bolt.cost;
        this.superBolt = false;
        this.superKind = 'bolt';
      }
    }
    this.state = 'attack';
    this.attack = name;
    this.stateFrame = 0;
    this.attackHasHit = false;
    if (name === 'bolt') fx.sound('bolt');
    return true;
  }

  takeHit(move, fromX, fx, damageOverride, canParry) {
    const damage = damageOverride ?? move.damage;
    const blocked = this.blocking && Math.sign(fromX - this.x) === this.facing;
    if (blocked) {
      // Parry: the block went up a blink before the blow landed, so the
      // blow is turned aside whole — no chip, and the attacker staggers.
      if (canParry && this.blockFrame <= PARRY.window) {
        this.meter = Math.min(100, this.meter + PARRY.meterGain);
        fx.burst(this.front, this.y - 95, '#ffd23e', 16);
        fx.floatText(this.x, this.y - 195, 'PARRY!', '#ffd23e');
        fx.hitstop(6);
        fx.shake(5);
        fx.sound('clash');
        return 'parried';
      }
      this.hp = Math.max(1, this.hp - 1);
      this.meter = Math.min(100, this.meter + 4 * (this.raging ? RAGE.meterMul : 1));
      // Guard break: the fifth blocked strike inside the window shatters
      // the guard — a long stagger, wide open for a punish. A parry never
      // reaches this branch, so the timed answer stays clean.
      this.blockChain += 1;
      this.blockChainTimer = GUARD.window;
      if (this.blockChain >= GUARD.breakAfter) {
        this.blockChain = 0;
        this.blockChainTimer = 0;
        this.endCombo(fx);
        this.state = 'hit';
        this.stateFrame = 0;
        this.hitstun = GUARD.stun;
        this.vx = Math.sign(this.x - fromX) * 3;
        fx.burst(this.front, this.y - 95, '#ff5340', 20);
        fx.floatText(this.x, this.y - 195, 'GUARD BREAK!', '#ff5340');
        fx.hitstop(8);
        fx.shake(10);
        fx.sound('clash');
        fx.guardbreak();
        return 'guardbreak';
      }
      this.state = 'hit';
      this.stateFrame = 0;
      this.hitstun = move.blockstun;
      this.vx = Math.sign(this.x - fromX) * 1.2;
      fx.spark(this.front, this.y - 95, '#cfe8ff', 6);
      fx.floatText(this.x, this.y - 165, 'BLOCKED', '#cfe8ff');
      fx.sound('block');
      return 'blocked';
    }
    this.hp = Math.max(0, this.hp - damage);
    this.meter = Math.min(100, this.meter + 8 * (this.raging ? RAGE.meterMul : 1));
    // Taking a hit ends the defender's own combo — its total is told
    // before the count resets.
    this.endCombo(fx);
    this.state = this.hp > 0 ? 'hit' : 'ko';
    this.stateFrame = 0;
    this.hitstun = move.hitstun;
    this.vx = Math.sign(this.x - fromX) * move.push;
    fx.spark(this.front, this.y - 95, '#ffe066', 12);
    fx.floatText(this.x, this.y - 165, `-${damage}`, '#ffffff');
    fx.sound(damage >= 9 ? 'kick' : 'jab');
    // Wall splat: a heavy blow that lands while the fighter is already
    // pinned against the arena wall sticks them there — extra stun and
    // a white burst, so the corner is a danger zone, not a safe place.
    if (damage >= WALL_SPLAT.minDamage && (this.x <= ARENA.left + 4 || this.x >= ARENA.right - 4)) {
      this.hitstun += WALL_SPLAT.extraStun;
      fx.burst(this.x, this.y - 90, '#ffffff', 14);
      fx.floatText(this.x, this.y - 200, 'WALL SPLAT!', '#ffffff');
      fx.shake(8);
      fx.wallsplat();
    }
    return 'hit';
  }

  update(input, foe, fx) {
    this.stateFrame += 1;
    // Rage wakes the moment the fighter drops to their last quarter of
    // health: one shout and a burst, then the aura and the bonuses speak
    // for themselves until the round ends.
    if (this.raging && !this.raged) {
      this.raged = true;
      fx.burst(this.x, this.y - 95, '#ff5340', 18);
      fx.floatText(this.x, this.y - 225, 'RAGE!', '#ff5340');
      fx.hitstop(4);
      fx.shake(5);
      fx.sound('clash');
    }
    if (this.state === 'block') this.blockFrame += 1;
    if (this.comboTimer > 0) {
      this.comboTimer -= 1;
      if (this.comboTimer === 0) this.endCombo(fx);
    }
    // A guard under no pressure recovers: the break chain fades.
    if (this.blockChainTimer > 0) {
      this.blockChainTimer -= 1;
      if (this.blockChainTimer === 0) this.blockChain = 0;
    }
    if (this.state === 'ko') {
      this.vx *= 0.9;
      this.x += this.vx;
      // A thrown fighter can be KO'd mid-air: gravity still brings the
      // body down to the ground instead of leaving it floating.
      if (!this.onGround) this.applyGravity();
      return;
    }
    if (this.state === 'hit') {
      this.x += this.vx;
      this.vx *= 0.86;
      // A thrown fighter is launched into the air: gravity brings them
      // down while the hitstun runs, so a throw reads as a real toss.
      if (!this.onGround) this.applyGravity();
      if (this.stateFrame >= this.hitstun) { this.state = 'idle'; this.stateFrame = 0; }
      this.clampPosition(foe);
      return;
    }
    if (this.state === 'attack') {
      const move = MOVES[this.attack];
      const total = move.startup + move.active + move.recovery;
      const f = this.stateFrame;
      if (f === move.startup + 1 && this.attack === 'bolt' && !this.attackHasHit) {
        this.attackHasHit = true;
        // A super's launch is a moment in itself: the screen freezes
        // for a beat, flashes gold-white, and SUPER! shouts over the
        // fighter — the biggest move in the game reads as the biggest
        // moment, and both players know a super just left the hand.
        if (this.superBolt) {
          fx.hitstop(10);
          fx.flash();
          fx.floatText(this.x, this.y - 200, 'SUPER!', '#ffd23e');
        }
        fx.bolt(this, this.front + this.facing * 20, this.y - 105, this.superBolt, this.superKind);
      }
      if (f > move.startup && f <= move.startup + move.active && !this.attackHasHit) {
        // A throw is not a strike: it ignores block and parry, and it
        // only grabs a grounded foe — a jumping foe is out of reach.
        if (this.attack === 'throw') {
          if (this.tryThrow(foe, fx)) this.attackHasHit = true;
        } else if (this.tryHit(foe, move, fx)) this.attackHasHit = true;
      }
      if (f >= total) { this.state = 'idle'; this.stateFrame = 0; this.attack = null; }
      this.applyGravity();
      this.clampPosition(foe);
      return;
    }
    if (this.state === 'taunt') {
      // The pose holds for the full taunt: no moving, no blocking, no
      // attacking — a taunting fighter is a sitting duck until it ends.
      if (this.stateFrame >= TAUNT.frames) { this.state = 'idle'; this.stateFrame = 0; }
      this.applyGravity();
      this.clampPosition(foe);
      return;
    }

    // Idle / walk / jump / block: read the player's keys.
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (input.block && this.onGround) {
      if (this.state !== 'block') this.blockFrame = 0;
      this.state = 'block';
      this.vx = 0;
    } else if (input.block && !this.onGround && (this.state === 'jump' || this.state === 'block')) {
      // Air block: holding block in the air guards a jump-in the same way
      // as on the ground — chip damage only, and a well-timed one still
      // parries. It costs the jump-in's momentum: no steering while the
      // guard is up, and no attack out of it until landing.
      if (this.state !== 'block') this.blockFrame = 0;
      this.state = 'block';
      this.vx = 0;
    } else if (dir !== 0 && this.onGround) {
      this.state = 'walk';
      this.facing = dir;
      this.walkPhase += 0.35;
      this.vx = dir * this.spec.walkSpeed;
    } else if (dir !== 0 && !this.onGround) {
      // Air steering: a jump can be steered in the air, so a jump-in is
      // an approach, not a coin flip — at 70% of walk speed, so the
      // defender still has time to answer it.
      this.vx = dir * this.spec.walkSpeed * 0.7;
    } else {
      if (this.onGround) this.state = 'idle';
      this.vx = 0;
    }
    if (input.jump && this.onGround) {
      this.vy = PHYSICS.jumpVelocity;
      this.onGround = false;
      this.state = 'jump';
      this.jumpsUsed = 1;
      fx.dust(this.x, this.y, 5);
      fx.sound('jump');
    } else if (input.jump && !this.onGround && this.jumpsUsed < 2) {
      // Double jump: one more jump in the air, slightly weaker than
      // the first — a second chance to reach a jump-in or escape a
      // corner, but only once per airtime.
      this.vy = PHYSICS.jumpVelocity * DOUBLE_JUMP.velocityMul;
      this.jumpsUsed = 2;
      fx.dust(this.x, this.y, 5);
      fx.sound('jump');
    }
    if (input.jab && this.onGround) this.startAttack('jab', fx);
    else if (input.kick && this.onGround) this.startAttack('kick', fx);
    else if (input.bolt && this.onGround) this.startAttack('bolt', fx);
    else if (input.throw && this.onGround) this.startAttack('throw', fx);
    else if (input.taunt && this.onGround) this.startTaunt(fx);
    else if (input.kick && !this.onGround && this.state === 'jump') this.startAttack('airkick', fx);

    this.applyGravity();
    this.x += this.vx;
    this.clampPosition(foe);
  }

  tryHit(foe, move, fx) {
    if (!foe.alive || foe.state === 'ko') return false;
    // Each fighter's own reach and weight: Tide's kick stretches further
    // and hits harder, Ember's jab snaps out a little further instead.
    const range = this.attack === 'kick' ? this.spec.kickRange
      : this.attack === 'jab' ? this.spec.jabRange : move.range;
    const damage = this.attack === 'kick' ? this.spec.kickDamage : move.damage;
    const reach = this.front + this.facing * range;
    const foeFront = foe.x + foe.facing * HALF_W;
    const inRange = this.facing === 1 ? reach >= foeFront : reach <= foeFront;
    // A diving kick drops onto the foe from above, so its window opens
    // higher than a standing blow's: the foot, not the chest, is the hit.
    const vertical = this.attack === 'airkick'
      ? foe.hurtTop < this.y + 40 && foe.y > this.y - BODY_H - 40
      : foe.hurtTop < this.y - 30 && foe.y > this.y - BODY_H - 40;
    if (!inRange || !vertical) return false;
    // Counter hit: the foe is still winding up their own attack, so the
    // blow lands clean — more damage, a longer freeze, a shout on screen.
    // Rage stacks on top of it: a raging counter is the hardest single
    // hit in the game, and the read that earns it is the one to make.
    const counter = foe.state === 'attack' && foe.stateFrame <= MOVES[foe.attack].startup;
    let dealt = counter ? Math.round(damage * COUNTER.damageMul) : damage;
    if (this.raging) dealt = Math.round(dealt * RAGE.damageMul);
    const foeHpBefore = foe.hp;
    const result = foe.takeHit(move, this.x, fx, dealt, true);
    if (result === 'parried') {
      // The defender turned the blow aside: the attacker staggers,
      // wide open for a punish, and the read is counted for the match.
      fx.parry();
      this.state = 'hit';
      this.stateFrame = 0;
      this.attack = null;
      this.hitstun = PARRY.stun;
      this.vx = Math.sign(this.x - foe.x) * 2;
      return true;
    }
    if (result === 'hit' && counter) {
      fx.floatText(foe.x, foe.y - 195, 'COUNTER!', '#ffd23e');
      fx.burst(foe.front, foe.y - 95, '#ffd23e', COUNTER.sparkBonus);
      fx.hitstop(COUNTER.hitstopBonus);
      fx.shake(9);
      fx.sound('clash');
    }
    if (result === 'hit') {
      // First blood: the first clean hit of the round is a moment —
      // a shout, and a small meter bonus for the fighter who drew it.
      fx.firstBlood(this, foe.x, foe.y);
      // Blows landed in quick succession count up as a combo.
      this.combo += 1;
      this.comboTimer = COMBO_WINDOW;
      // Match stats: the damage that actually landed, and the best
      // combo of the match — the winner's screen reports both.
      this.dmgDealt += foeHpBefore - foe.hp;
      this.comboDamage += foeHpBefore - foe.hp;
      fx.hitLanded();
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      if (this.combo >= 2) fx.floatText(this.x, this.y - 210, `${this.combo} HITS!`, '#ffd23e');
    }
    if (result === 'hit' && this.attack === 'airkick') {
      fx.floatText(foe.x, foe.y - 225, 'AIR KICK!', '#ffd23e');
    }
    this.meter = Math.min(100, this.meter + move.meter * (this.raging ? RAGE.meterMul : 1));
    fx.hitstop(move.hitstop);
    fx.shake(damage >= 9 ? 7 : 4);
    return result === 'hit' || result === 'blocked' || result === 'guardbreak';
  }

  tryThrow(foe, fx) {
    if (!foe.alive || foe.state === 'ko') return false;
    // A jump beats a throw: an airborne foe is out of the grab's reach.
    if (!foe.onGround) return false;
    if (Math.abs(foe.x - this.x) > MOVES.throw.range) return false;
    const foeHpBefore = foe.hp;
    foe.takeThrow(this.x, fx);
    this.dmgDealt += foeHpBefore - foe.hp;
    fx.firstBlood(this, foe.x, foe.y);
    this.meter = Math.min(100, this.meter + MOVES.throw.meter);
    fx.hitstop(MOVES.throw.hitstop);
    fx.shake(8);
    return true;
  }

  // The grab itself: no block, no parry, no chip — the foe is picked up
  // and tossed through the air, landing in a long stagger. A throw that
  // finishes the round is a K.O. like any other blow.
  takeThrow(fromX, fx) {
    this.hp = Math.max(0, this.hp - MOVES.throw.damage);
    this.meter = Math.min(100, this.meter + 8);
    this.endCombo(fx);
    this.state = this.hp > 0 ? 'hit' : 'ko';
    this.stateFrame = 0;
    this.hitstun = MOVES.throw.hitstun;
    this.vx = Math.sign(this.x - fromX) * MOVES.throw.push;
    this.vy = -11;
    this.onGround = false;
    fx.burst(this.x, this.y - 95, '#ffd23e', 16);
    fx.floatText(this.x, this.y - 195, 'THROW!', '#ffd23e');
    fx.hitstop(MOVES.throw.hitstop);
    fx.shake(8);
    fx.sound('kick');
    fx.thrown();
    return 'thrown';
  }

  applyGravity() {
    if (!this.onGround) {
      this.vy = Math.min(PHYSICS.maxFall, this.vy + PHYSICS.gravity);
      this.y += this.vy;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.onGround = true;
        this.jumpsUsed = 0;
        if (this.state === 'jump') { this.state = 'idle'; this.stateFrame = 0; }
      }
    }
  }

  clampPosition(foe) {
    this.x = Math.max(ARENA.left, Math.min(ARENA.right, this.x));
    // Bodies never overlap: push apart so attacks read at arm's length.
    const minGap = HALF_W * 2 + 6;
    const gap = this.x - foe.x;
    if (Math.abs(gap) < minGap && foe.state !== 'ko') {
      const push = (minGap - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      this.x += dir * push;
      foe.x -= dir * push;
      this.x = Math.max(ARENA.left, Math.min(ARENA.right, this.x));
      foe.x = Math.max(ARENA.left, Math.min(ARENA.right, foe.x));
    }
  }
}

// ---- Drawing: one procedural body, posed by state, coloured by fighter. ----

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFighter(ctx, f, time) {
  const s = f.spec;
  const d = f.facing;
  const bob = f.state === 'idle' ? Math.sin(time * 0.09 + f.x) * 2.5 : 0;
  const crouch = f.state === 'block' ? 10 : f.state === 'hit' ? 4 : 0;
  const lean = f.state === 'hit' ? -0.22 * d : f.state === 'walk' ? 0.08 * d
    : f.state === 'attack' && f.attack === 'airkick' ? 0.18 * d : 0;
  const hipY = f.y - 62 + crouch;
  const shoulderY = f.y - 112 + crouch + bob;
  const headY = f.y - 136 + crouch + bob;

  ctx.save();
  if (f.state === 'ko') {
    // Lying flat, face up, on the ground.
    ctx.translate(f.x, f.y - 14);
    ctx.rotate(-0.06 * d);
    ellipse(ctx, 0, 0, 66, 13, 'rgba(0,0,0,0.30)');
    limb(ctx, -58 * d, -4, -20 * d, -8, 15, s.dark);
    limb(ctx, -58 * d, 4, -24 * d, 8, 15, s.dark);
    ellipse(ctx, 0, -6, 34, 20, s.skin);
    ellipse(ctx, 0, -12, 30, 14, s.light);
    limb(ctx, 26 * d, -8, 52 * d, -14, 12, s.skin);
    limb(ctx, 26 * d, 2, 50 * d, 6, 12, s.skin);
    ctx.restore();
    drawHead(ctx, f, f.x + 62 * d, f.y - 26, 0, true);
    return;
  }

  // Ground shadow.
  ellipse(ctx, f.x, f.y + 4, 52, 9, 'rgba(0,0,0,0.32)');

  // Rage aura: a pulsing red glow around a fighter on their last quarter
  // of health, so the comeback reads from across the screen.
  if (f.raging) {
    const pulse = 0.30 + 0.14 * Math.sin(time * 0.3);
    const glow = ctx.createRadialGradient(f.x, f.y - 80, 10, f.x, f.y - 80, 115);
    glow.addColorStop(0, `rgba(255, 60, 60, ${pulse})`);
    glow.addColorStop(1, 'rgba(255, 60, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 80, 115, 0, Math.PI * 2);
    ctx.fill();
  }

  // Legs.
  const swing = f.state === 'walk' ? Math.sin(f.walkPhase) * 22 : 0;
  const airTuck = f.state === 'jump' || (f.state === 'attack' && f.attack === 'airkick') ? 26 : 0;
  const frontFootX = f.x + d * (18 + swing);
  const backFootX = f.x - d * (16 - swing);
  limb(ctx, f.x - d * 8, hipY, f.x - d * 14, f.y - 26 - airTuck * 0.4, 15, s.dark);
  limb(ctx, f.x - d * 14, f.y - 26 - airTuck * 0.4, backFootX, f.y - 4, 13, s.cloth);
  limb(ctx, f.x + d * 8, hipY, f.x + d * 12, f.y - 26 - airTuck, 15, s.dark);
  if (f.state === 'attack' && f.attack === 'airkick') {
    const move = MOVES.airkick;
    const ext = f.stateFrame > move.startup ? 1 : 0.3;
    // Diving kick: the leg drives down-forward, foot first, while the
    // other leg tucks up under the body.
    limb(ctx, f.x + d * 12, f.y - 26 - airTuck, f.x + d * (34 + 66 * ext), f.y - 44 + 34 * ext, 14, s.cloth);
    ellipse(ctx, f.x + d * (38 + 66 * ext), f.y - 44 + 34 * ext, 12, 9, s.trim);
  } else if (f.state === 'attack' && f.attack === 'kick') {
    const move = MOVES.kick;
    const ext = f.stateFrame > move.startup ? 1 : 0.3;
    limb(ctx, f.x + d * 12, f.y - 26 - airTuck, f.x + d * (30 + 78 * ext), f.y - 96, 14, s.cloth);
    ellipse(ctx, f.x + d * (34 + 78 * ext), f.y - 96, 12, 9, s.trim);
  } else {
    limb(ctx, f.x + d * 12, f.y - 26 - airTuck, frontFootX, f.y - 4, 13, s.cloth);
  }

  // Torso, leaning with the pose.
  ctx.save();
  ctx.translate(f.x, shoulderY + 24);
  ctx.rotate(lean);
  ellipse(ctx, 0, -2, 27, 34, s.skin);
  ellipse(ctx, 0, 6, 21, 24, s.light);
  // Belt and cloth sash.
  ctx.fillStyle = s.cloth;
  ctx.fillRect(-26, 12, 52, 12);
  ctx.fillStyle = s.trim;
  ctx.fillRect(-26, 12, 52, 3);
  ctx.restore();

  // Arms.
  const shX = f.x + d * 10;
  const shY = shoulderY + 6;
  if (f.state === 'attack' && f.attack === 'throw') {
    // The grab: both arms reach forward together to seize the foe, the
    // body leaning into the throw — the pose reads before the toss lands.
    const ext = f.stateFrame > MOVES.throw.startup ? 1 : 0.4;
    limb(ctx, shX, shY, f.x + d * (24 + 40 * ext), shY - 10, 13, s.skin);
    limb(ctx, shX - d * 6, shY + 6, f.x + d * (20 + 36 * ext), shY + 8, 12, s.skin);
    ellipse(ctx, f.x + d * (28 + 40 * ext), shY - 10, 9, 9, s.light);
  } else if (f.state === 'attack' && f.attack === 'jab') {
    const move = MOVES.jab;
    const ext = f.stateFrame > move.startup ? 1 : 0.35;
    limb(ctx, shX, shY, f.x + d * (24 + 58 * ext), shY - 14, 13, s.skin);
    ellipse(ctx, f.x + d * (28 + 58 * ext), shY - 14, 10, 10, s.light);
    limb(ctx, shX - d * 8, shY + 4, f.x - d * 6, shY + 22, 12, s.skin);
  } else if (f.state === 'attack' && f.attack === 'bolt') {
    const reach = f.stateFrame > MOVES.bolt.startup ? 1 : 0.4;
    limb(ctx, shX, shY, f.x + d * (20 + 34 * reach), shY - 18, 12, s.skin);
    limb(ctx, shX - d * 6, shY + 6, f.x + d * (16 + 30 * reach), shY - 8, 12, s.skin);
    if (f.stateFrame > MOVES.bolt.startup) {
      ctx.fillStyle = f.key === 'ember' ? '#ffcf5e' : '#8fd8ff';
      ctx.beginPath();
      ctx.arc(f.x + d * 62, shY - 16, 9 + Math.sin(time * 0.5) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (f.state === 'block') {
    limb(ctx, shX, shY, f.x + d * 26, shY - 26, 13, s.skin);
    limb(ctx, shX - d * 6, shY + 6, f.x + d * 22, shY - 8, 12, s.skin);
  } else if (f.state === 'hit') {
    limb(ctx, shX, shY, f.x - d * 22, shY - 18, 12, s.skin);
    limb(ctx, shX - d * 6, shY + 6, f.x - d * 18, shY + 14, 12, s.skin);
  } else if (f.state === 'win' || f.state === 'taunt') {
    limb(ctx, shX, shY, f.x + d * 16, shY - 52, 12, s.skin);
    ellipse(ctx, f.x + d * 16, shY - 56, 9, 9, s.light);
    limb(ctx, shX - d * 6, shY + 6, f.x - d * 16, shY + 20, 12, s.skin);
  } else {
    // Guard: fists up in front of the chin, bobbing with the idle sway.
    const guard = Math.sin(time * 0.09 + f.x) * 2;
    limb(ctx, shX, shY, f.x + d * 24, shY - 22 + guard, 13, s.skin);
    limb(ctx, shX - d * 6, shY + 6, f.x + d * 18, shY - 6 + guard, 12, s.skin);
  }

  drawHead(ctx, f, f.x + d * 6, headY, lean, false);

  // Tide's scarf and Ember's tail trail behind the body.
  if (f.key === 'tide') {
    ctx.strokeStyle = s.trim;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x - d * 12, shoulderY + 8);
    ctx.quadraticCurveTo(f.x - d * 58, shoulderY + 18 + Math.sin(time * 0.12) * 7, f.x - d * 92, shoulderY + 34 + Math.sin(time * 0.12 + 1) * 9);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(f.x - d * 18, hipY + 6);
    ctx.quadraticCurveTo(f.x - d * 62, hipY - 6 + Math.sin(time * 0.1) * 6, f.x - d * 78, hipY - 34 + Math.sin(time * 0.1 + 1) * 7);
    ctx.quadraticCurveTo(f.x - d * 52, hipY - 26, f.x - d * 20, hipY - 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Head and silhouette: Ember's fox ears and flame tuft, Tide's heron crest.
function drawHead(ctx, f, x, y, lean, lying) {
  const s = f.spec;
  const d = f.facing;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(leaning(lean, lying));
  if (f.key === 'ember') {
    ctx.fillStyle = s.dark;
    ctx.beginPath();
    ctx.moveTo(-14, -12); ctx.lineTo(-20, -38); ctx.lineTo(-4, -20); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, -14); ctx.lineTo(18, -38); ctx.lineTo(24, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = s.light;
    ctx.beginPath();
    ctx.moveTo(-13, -14); ctx.lineTo(-17, -30); ctx.lineTo(-6, -19); ctx.closePath(); ctx.fill();
    // Flame tuft.
    ctx.fillStyle = '#ffb03c';
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.quadraticCurveTo(-22, -30, -8, -26);
    ctx.quadraticCurveTo(-4, -38, 6, -26);
    ctx.quadraticCurveTo(16, -32, 14, -14);
    ctx.closePath();
    ctx.fill();
  } else {
    // Swept crest fin.
    ctx.fillStyle = s.trim;
    ctx.beginPath();
    ctx.moveTo(-6, -16);
    ctx.quadraticCurveTo(-34, -34, -52, -22);
    ctx.quadraticCurveTo(-30, -18, -8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = s.dark;
    ctx.beginPath();
    ctx.moveTo(-12, -16); ctx.lineTo(-20, -26); ctx.lineTo(-2, -20); ctx.closePath(); ctx.fill();
  }
  ellipse(ctx, 0, 0, 21, 22, s.skin);
  // Eyes: determined, looking toward the foe; X eyes when KO'd.
  if (f.state === 'ko' || lying) {
    ctx.strokeStyle = '#26221f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(d * 4 - 5, -6); ctx.lineTo(d * 4 + 5, 2);
    ctx.moveTo(d * 4 + 5, -6); ctx.lineTo(d * 4 - 5, 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#26221f';
    ctx.beginPath();
    ctx.arc(d * 7, -3, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(d * 8, -4.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Headband with the fighter's trim colour.
  ctx.fillStyle = s.trim;
  ctx.fillRect(-20, -13, 40, 5);
  ctx.restore();
}

function leaning(lean, lying) { return lying ? 0 : lean; }

export { BODY_H, BOLT };
