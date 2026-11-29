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
  // The special is a projectile: the attacker recovers while the bolt flies.
  bolt:  { startup: 15, active: 2,  recovery: 22, range: 0,  damage: 8,  hitstun: 16, blockstun: 10, hitstop: 5, meter: 0,  push: 2.6, cost: 30 },
};

export const BOLT = { speed: 7.5, radius: 15, life: 240 };

// Keys: player 1 on the left hand, player 2 on the arrows + punctuation.
export const CONTROLS = {
  p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS', jab: 'KeyF', kick: 'KeyG', bolt: 'KeyH' },
  p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown', jab: 'Comma', kick: 'Period', bolt: 'Slash' },
};

export const FIGHTERS = {
  ember: {
    name: 'EMBER',
    title: 'the Fox Flame',
    skin: '#ff7a3c', dark: '#c33d12', light: '#ffc46b', accent: '#ffe9a8',
    cloth: '#8e1f2f', trim: '#ffd23e',
  },
  tide: {
    name: 'TIDE',
    title: 'the Heron Current',
    skin: '#3fa9f5', dark: '#155e9e', light: '#8fd8ff', accent: '#d6f6ff',
    cloth: '#123f6b', trim: '#7dfcd2',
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
