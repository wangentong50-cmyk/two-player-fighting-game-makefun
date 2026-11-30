// The HUD: angled health bars with chip damage, names, the round timer,
// round pips, super meters, and the big centre announcements (ROUND 1,
// FIGHT!, K.O., the winner). All of it is canvas text and shapes.
import { MATCH, VIEW } from './config.js';
import { isMuted } from './audio.js';

const BAR_W = 480;
const BAR_H = 26;

function bar(ctx, x, y, w, h, frac, chipFrac, color, flip, dangerPulse) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(10, 6, 14, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w - 14, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  // Chip damage trails behind the live bar.
  if (chipFrac > frac) {
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(3, 3, Math.max(0, (w - 6) * chipFrac), h - 6);
  }
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, color);
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(3, 3, Math.max(0, (w - 6) * frac), h - 6);
  // Low health: the remaining bar pulses red so the danger reads at a glance.
  if (dangerPulse > 0 && frac > 0) {
    ctx.fillStyle = `rgba(255, 60, 60, ${0.35 * dangerPulse})`;
    ctx.fillRect(3, 3, Math.max(0, (w - 6) * frac), h - 6);
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(255, 60, 60, ${0.4 + 0.6 * dangerPulse})`;
    ctx.strokeRect(0, 0, w, h);
  }
  ctx.restore();
}

function pips(ctx, cx, y, wins, color) {
  for (let i = 0; i < 2; i += 1) {
    ctx.beginPath();
    ctx.arc(cx + (i - 0.5) * 26, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = i < wins ? color : 'rgba(255,255,255,0.25)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.stroke();
  }
}

function meter(ctx, x, y, w, frac, color, flip, readyPulse) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(10, 6, 14, 0.85)';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillStyle = color;
  ctx.fillRect(2, 2, Math.max(0, (w - 4) * frac), 8);
  if (frac >= 0.3) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.3, 0, 2, 12);
  }
  // A full meter flashes gold: the super fireball is ready.
  if (readyPulse > 0) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(255, 210, 62, ${0.35 + 0.65 * readyPulse})`;
    ctx.strokeRect(-1, -1, w + 2, 14);
  }
  ctx.restore();
}

export function drawHud(ctx, match) {
  const { p1, p2 } = match;
  const leftX = 40;
  const rightX = VIEW.width - 40;

  // Health bars. Low health pulses red.
  const danger1 = p1.hp <= 25 ? 0.5 + 0.5 * Math.sin(match.time * 0.25) : 0;
  const danger2 = p2.hp <= 25 ? 0.5 + 0.5 * Math.sin(match.time * 0.25) : 0;
  bar(ctx, leftX, 30, BAR_W, BAR_H, p1.hp / 100, p1.chip / 100, '#ff5340', false, danger1);
  bar(ctx, rightX - BAR_W, 30, BAR_W, BAR_H, p2.hp / 100, p2.chip / 100, '#38b6ff', true, danger2);

  // Names and round pips.
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText(p1.spec.name, leftX + 6, 84);
  ctx.fillText(p1.spec.name, leftX + 6, 84);
  ctx.textAlign = 'right';
  ctx.strokeText(p2.spec.name, rightX - 6, 84);
  ctx.fillText(p2.spec.name, rightX - 6, 84);
  pips(ctx, leftX + 60, 104, p1.wins, '#ffd23e');
  pips(ctx, rightX - 60, 104, p2.wins, '#ffd23e');

  // Match point: one round away from taking the match, and the HUD says
  // so under the leader's health bar — the whole room knows the stakes.
  const mpPulse = 0.65 + 0.35 * Math.sin(match.time * 0.3);
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = `rgba(255, 210, 62, ${mpPulse})`;
  if (p1.wins === MATCH.roundsToWin - 1) {
    ctx.textAlign = 'left';
    ctx.fillText('MATCH POINT', leftX + 6, 130);
    match.matchPointShown = true;
  }
  if (p2.wins === MATCH.roundsToWin - 1) {
    ctx.textAlign = 'right';
    ctx.fillText('MATCH POINT', rightX - 6, 130);
    match.matchPointShown = true;
  }

  // Rage tag: a fighter on their last quarter of health hits 50% harder
  // and builds meter twice as fast — the tag says so under their bar.
  const ragePulse = 0.6 + 0.4 * Math.sin(match.time * 0.3);
  ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = `rgba(255, 83, 64, ${ragePulse})`;
  if (p1.raging) {
    ctx.textAlign = 'left';
    ctx.fillText('RAGE!', leftX + 116, 111);
  }
  if (p2.raging) {
    ctx.textAlign = 'right';
    ctx.fillText('RAGE!', rightX - 116, 111);
  }

  // Timer.
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(10, 6, 14, 0.85)';
  ctx.beginPath();
  ctx.arc(cx, 52, 34, 0, Math.PI * 2);
  ctx.fill();
  // The last ten seconds pulse the clock red, so the round running out
  // is felt at a glance — not just read off a small number.
  const clockDanger = match.timeLeft <= 10 && !match.suddenDeath && match.phase === 'fight';
  ctx.lineWidth = clockDanger ? 5 : 3;
  ctx.strokeStyle = clockDanger ? `rgba(255, 60, 60, ${0.6 + 0.4 * Math.sin(match.time * 0.3)})` : '#ffd23e';
  ctx.stroke();
  ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  // In sudden death the clock reads SD: the round has no time left, only
  // one hit left in it.
  ctx.fillStyle = match.suddenDeath ? '#ff5340' : match.timeLeft <= 10 ? '#ff5340' : '#ffffff';
  ctx.fillText(match.suddenDeath ? 'SD' : String(Math.max(0, Math.ceil(match.timeLeft))), cx, 64);

  // Super meters, bottom corners. A full meter flashes gold: READY!
  const ready1 = p1.meter >= 100 ? 0.5 + 0.5 * Math.sin(match.time * 0.3) : 0;
  const ready2 = p2.meter >= 100 ? 0.5 + 0.5 * Math.sin(match.time * 0.3) : 0;
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('SUPER  [H]', leftX, VIEW.height - 34);
  if (ready1 > 0) {
    ctx.fillStyle = `rgba(255, 210, 62, ${0.55 + 0.45 * ready1})`;
    ctx.fillText(`READY! ${p1.spec.superName}`, leftX + 96, VIEW.height - 34);
  }
  meter(ctx, leftX, VIEW.height - 26, 260, p1.meter / 100, '#ff9a3c', false, ready1);
  ctx.textAlign = 'right';
  ctx.fillText('[ / ]  SUPER', rightX, VIEW.height - 34);
  if (ready2 > 0) {
    ctx.fillStyle = `rgba(255, 210, 62, ${0.55 + 0.45 * ready2})`;
    ctx.fillText(`READY! ${p2.spec.superName}`, rightX - 96, VIEW.height - 34);
  }
  meter(ctx, rightX - 260, VIEW.height - 26, 260, p2.meter / 100, '#3fa9f5', false, ready2);

  // Controls reminder, small, on the title screen only.
  if (match.phase === 'title') {
    ctx.font = '17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('P1: A/D move · W jump · S block (timed = parry) · F punch · G kick · H fireball · J throw · T taunt · M mute', cx, VIEW.height - 66);
    ctx.fillText("P2: ←/→ move · ↑ jump · ↓ block (timed = parry) · , punch · . kick · / fireball · ; throw · ' taunt · P pause", cx, VIEW.height - 42);
  }

  // Muted: a small tag at the bottom centre, so a silent game never
  // looks broken — M brings the sound back.
  if (isMuted()) {
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 154, 138, 0.9)';
    ctx.fillText('SOUND OFF — PRESS M', cx, VIEW.height - 14);
  }
}

// The winner's screen, in numbers: each fighter's damage dealt and best
// combo for the match, then how the whole match played out — hits,
// fireballs, clashes, parries and throws. The match's story, not just
// its last frame.
export function drawMatchStats(ctx, match) {
  const { p1, p2 } = match;
  const cx = VIEW.width / 2;
  const top = 392;
  const w = 640;
  const h = 158;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 6, 14, 0.78)';
  ctx.strokeStyle = 'rgba(255, 210, 62, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, top, w, h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('MATCH STATS', cx, top + 32);
  const row = (f, y, color) => {
    ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.fillText(f.spec.name, cx - w / 2 + 28, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${f.dmgDealt} damage  ·  best combo ${f.maxCombo}`, cx + w / 2 - 28, y);
  };
  row(p1, top + 66, '#ff7a3c');
  row(p2, top + 98, '#3fa9f5');
  ctx.font = '18px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d6f6ff';
  ctx.fillText(
    `HITS ${match.hitsLanded}  ·  FIREBALLS ${match.boltsFired}  ·  CLASHES ${match.clashes}  ·  PARRIES ${match.parries}  ·  THROWS ${match.throws}`,
    cx, top + 134,
  );
  ctx.restore();
}

// Big centre text with a scale-in pop and a dark outline.
export function banner(ctx, text, sub, progress, color = '#ffffff') {
  const cx = VIEW.width / 2;
  const cy = 300;
  const scale = progress < 0.15 ? 0.6 + (progress / 0.15) * 0.5 : 1.1 - Math.min(0.1, (progress - 0.15) * 0.2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.font = 'bold 96px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(20,6,16,0.85)';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  if (sub) {
    ctx.font = 'bold 28px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(sub, 0, 52);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(sub, 0, 52);
  }
  ctx.restore();
}
