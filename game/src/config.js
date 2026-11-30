// Ember vs Tide: a two-player fighting game. All tuning lives here so the
// match can be rebalanced without touching the fighters, the stage or the HUD.
export const VIEW = { width: 1280, height: 720 };
export const GROUND_Y = 600;
export const ARENA = { left: 90, right: 1190 };
export const STEP = 1 / 60;

export const MATCH = {
  roundsToWin: 2,
  roundSeconds: 60,
  introFrames: 95,
  fightFrames: 55,
  koFrames: 150,
  endFrames: 260,
};

export const PHYSICS = {
  walkSpeed: 3.4,
  jumpVelocity: -13.5,
  gravity: 0.72,
  maxFall: 16,
  pushback: 2.2,
};

// One move table per attack. startup/active/recovery are frames at 60 fps;
// range is the reach in pixels from the attacker's front edge; damage is
// health points; hitstop freezes both fighters so a hit lands with weight.
export const MOVES = {
  jab:   { startup: 4,  active: 3,  recovery: 9,  range: 84,  damage: 5,  hitstun: 13, blockstun: 8,  hitstop: 4, meter: 7,  push: 1.6 },
  kick:  { startup: 10, active: 4,  recovery: 15, range: 120, damage: 9,  hitstun: 18, blockstun: 11, hitstop: 6, meter: 10, push: 3.2 },
  // The air kick is a diving kick, only in the air: a long active window
  // while the fighter falls, so a jump-in is a real approach — it beats
  // a fireball war, and a standing jab on the way up beats it back.
  airkick: { startup: 6, active: 8, recovery: 6, range: 104, damage: 10, hitstun: 18, blockstun: 11, hitstop: 6, meter: 10, push: 3.0 },
  // The throw is a close grab that ignores block and tosses the foe into
  // the air — the answer to a fighter who only ever blocks. It whiffs
  // against a foe in the air (jump it) and its 7-frame startup loses to a
  // fast jab, so the triangle is complete: strikes beat throws, throws
  // beat blocks, blocks beat strikes. A match-up you can learn.
  throw:  { startup: 7, active: 2, recovery: 16, range: 84,  damage: 12, hitstun: 30, blockstun: 0,  hitstop: 8, meter: 12, push: 4.5 },
  // The special is a projectile: the attacker recovers while the bolt flies.
  bolt:  { startup: 15, active: 2,  recovery: 22, range: 0,  damage: 8,  hitstun: 16, blockstun: 10, hitstop: 5, meter: 0,  push: 2.6, cost: 30 },
};

// Counter hits: landing a blow while the foe is still winding up their own
// attack. Reading the opponent pays: more damage, longer freeze, a shout.
export const COUNTER = { damageMul: 1.5, hitstopBonus: 3, sparkBonus: 10 };

// Parry: a block raised just as the blow lands turns it aside clean —
// no chip damage, the attacker staggers, and the defender gains meter.
// Timing the block pays, not just holding it down.
export const PARRY = { window: 8, stun: 20, meterGain: 15 };

// Combo: blows landed in quick succession count up; the count breaks
// when the fighter takes a hit or stops landing blows for a while.
export const COMBO_WINDOW = 90;

// A full meter turns the next fireball into an inferno bolt: bigger, hotter,
// worth the wait. It spends the whole meter, so it is a commitment.
export const SUPER_BOLT = { damage: 14, radius: 22, speed: 9, cost: 100, color: '#ffd23e', core: '#fff3c4' };

// Tide's super is a different beast: a tidal wave that rolls along the
// ground instead of flying through the air. It can only be dodged by
// jumping over it (or blocked for chip) — so the two fighters' supers
// demand opposite answers, and the match-up has a real decision in it.
export const TIDE_WAVE = { damage: 14, speed: 6, cost: 100, radius: 30, color: '#3fa9f5', core: '#d6f6ff' };

// Rage: a fighter down to their last quarter of health fights back
// harder — 50% more damage and twice the meter gain, with a red aura and
// a shout on screen. A beating is not the end of the round: the fighter
// behind gets a real comeback, and the fighter ahead has to finish the
// job instead of sitting on a lead.
export const RAGE = { hpBelow: 25, damageMul: 1.5, meterMul: 2 };

// Guard break: a block is not a wall to hide behind forever — five
// blocked strikes inside a short window shatter the guard, and the
// defender staggers wide open. A parry never counts toward it, so the
// timed answer stays clean, and the chain fades if the pressure stops.
export const GUARD = { breakAfter: 5, window: 150, stun: 45 };

// The winner's last word: a line that fits the fighter, picked by the
// round count so it is deterministic in screenshots.
export const WIN_QUOTES = {
  ember: ['The flame never dies.', 'Burn bright, fade never.'],
  tide: ['The current always wins.', 'Still waters run deep.'],
};

// Double jump: one more jump in the air, slightly weaker than the
// first — a second chance to reach a jump-in or escape a corner, but
// only once per airtime. Landing resets the count.
export const DOUBLE_JUMP = { velocityMul: 0.92 };

// Wall splat: a heavy blow that lands while the fighter is already
// pinned against the arena wall sticks them there — extra stun and a
// white burst, so the corner is a danger zone, not a safe place.
export const WALL_SPLAT = { minDamage: 8, extraStun: 20 };

// First blood: the first clean hit of the round is a moment — a shout
// over the victim and a small meter bonus for the fighter who drew it.
// Blocked blows and parries never count: it has to be a real hit.
export const FIRST_BLOOD = { meterGain: 5 };

// Taunt: showboating pays — hold still and mock the foe for 40 frames
// and the crowd's roar banks meter. The catch is the pose: a taunting
// fighter cannot move, block or attack, so a taunt at the wrong moment
// is a free hit for the opponent. Swagger with a price.
export const TAUNT = { frames: 40, meterGain: 25 };

// Fireball clash: two opposing bolts that meet mid-air cancel in a burst
// of sparks and feed both fighters' meters — a fireball war builds the
// super, so throwing fireballs at each other is a real decision, not a
// stall. The burst, the shout and the freeze make the moment read.
export const CLASH = { meterGain: 10, hitstop: 6, shake: 5, whiteBurst: 18, goldBurst: 18 };

export const BOLT = { speed: 7.5, radius: 15, life: 240 };

// Keys: player 1 on the left hand, player 2 on the arrows + punctuation.
export const CONTROLS = {
  p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS', jab: 'KeyF', kick: 'KeyG', bolt: 'KeyH', throw: 'KeyJ', taunt: 'KeyT' },
  p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown', jab: 'Comma', kick: 'Period', bolt: 'Slash', throw: 'Semicolon', taunt: 'Quote' },
};

export const FIGHTERS = {
  // The match-up: Ember is the faster fighter, Tide the longer-reaching
  // one. Same health, same buttons, different answers to the same spacing.
  ember: {
    name: 'EMBER',
    title: 'the Fox Flame',
    superName: 'INFERNO BOLT',
    skin: '#ff7a3c', dark: '#c33d12', light: '#ffc46b', accent: '#ffe9a8',
    cloth: '#8e1f2f', trim: '#ffd23e',
    walkSpeed: 3.9, jabRange: 92, kickRange: 112, kickDamage: 8,
  },
  tide: {
    name: 'TIDE',
    title: 'the Heron Current',
    superName: 'TIDAL WAVE',
    skin: '#3fa9f5', dark: '#155e9e', light: '#8fd8ff', accent: '#d6f6ff',
    cloth: '#123f6b', trim: '#7dfcd2',
    walkSpeed: 3.1, jabRange: 80, kickRange: 136, kickDamage: 11,
  },
};

// Deterministic random: the same seed always draws the same petals, sparks
// and screenshot scenes, so a screenshot is a real render, not a lucky frame.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
