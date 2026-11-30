// The stage: a floating island dojo at sunset, drawn entirely in code —
// gradient sky, a low sun, layered mountains, drifting petals and two stone
// lanterns. Nothing is loaded from a file.
import { GROUND_Y, VIEW, mulberry32 } from './config.js';

const PETALS = 26;

export class Stage {
  constructor(seed = 77) {
    const random = mulberry32(seed);
    this.koFlash = 0;
    this.petals = [];
    for (let i = 0; i < PETALS; i += 1) {
      this.petals.push({
        x: random() * VIEW.width,
        y: random() * VIEW.height,
        size: 5 + random() * 6,
        speed: 0.4 + random() * 0.8,
        sway: random() * Math.PI * 2,
        hue: random() < 0.5 ? '#ffb7c9' : '#ffd9a8',
      });
    }
    this.clouds = [
      { x: 150, y: 120, s: 1.1 },
      { x: 620, y: 80, s: 0.8 },
      { x: 1020, y: 150, s: 1.3 },
    ];
  }

  update() {
    // A K.O. flares the sunset, then the light settles back down.
    if (this.koFlash > 0) this.koFlash = Math.max(0, this.koFlash - 0.008);
    for (const p of this.petals) {
      p.y += p.speed;
      p.sway += 0.02;
      p.x += Math.sin(p.sway) * 0.5;
      if (p.y > VIEW.height + 10) {
        p.y = -10;
        p.x = Math.random() * VIEW.width;
      }
      if (p.x < -10) p.x = VIEW.width + 10;
      if (p.x > VIEW.width + 10) p.x = -10;
    }
    for (const c of this.clouds) {
      c.x += 0.12;
      if (c.x > VIEW.width + 160) c.x = -160;
    }
  }

  draw(ctx, time) {
    // Sunset sky.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#2b1d4e');
    sky.addColorStop(0.45, '#8a3b63');
    sky.addColorStop(0.72, '#e2603f');
    sky.addColorStop(1, '#ffb347');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Sun with glow — wider and hotter while the K.O. flare burns.
    const sunX = 640;
    const sunY = 330;
    const glowR = 190 + this.koFlash * 170;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, glowR);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.9)');
    glow.addColorStop(0.4, 'rgba(255, 150, 80, 0.35)');
    glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200 - this.koFlash * 170, sunY - 200 - this.koFlash * 170, 400 + this.koFlash * 340, 400 + this.koFlash * 340);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 62, 0, Math.PI * 2);
    ctx.fill();

    // Clouds.
    ctx.fillStyle = 'rgba(255, 205, 180, 0.55)';
    for (const c of this.clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 70 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 46 * c.s, c.y + 6, 48 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Far mountains, then near hills.
    ctx.fillStyle = '#5d2f56';
    this.ridge(ctx, 0, 430, 210, 90, 3);
    ctx.fillStyle = '#40203f';
    this.ridge(ctx, 0, 470, 160, 70, 4);
    ctx.fillStyle = '#33202f';
    this.ridge(ctx, 0, 520, 120, 55, 5);

    // Distant torii gate on the horizon, silhouetted.
    ctx.fillStyle = '#1e1226';
    ctx.fillRect(1058, 470, 10, 62);
    ctx.fillRect(1142, 470, 10, 62);
    ctx.fillRect(1042, 452, 128, 12);
    ctx.fillRect(1058, 482, 96, 8);

    // Floating island: rock underside and grassy top.
    ctx.fillStyle = '#4a2c33';
    ctx.beginPath();
    ctx.moveTo(40, GROUND_Y);
    ctx.lineTo(1240, GROUND_Y);
    ctx.lineTo(1150, 690);
    ctx.lineTo(640, 718);
    ctx.lineTo(130, 690);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6d8f5a';
    ctx.fillRect(30, GROUND_Y - 12, 1220, 16);
    ctx.fillStyle = '#87ab6d';
    ctx.fillRect(30, GROUND_Y - 12, 1220, 5);
    // Stone tiles on the fighting ground.
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    for (let x = 130; x < 1240; x += 110) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - 12);
      ctx.lineTo(x - 14, GROUND_Y + 2);
      ctx.stroke();
    }

    // Stone lanterns at both ends of the arena.
    this.lantern(ctx, 74, GROUND_Y);
    this.lantern(ctx, 1206, GROUND_Y);

    // Drifting petals.
    for (const p of this.petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(p.sway * 2) * 0.8);
      ctx.fillStyle = p.hue;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Vignette so the fighters read against the sky.
    const vig = ctx.createRadialGradient(640, 360, 260, 640, 360, 760);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(20,8,24,0.35)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // K.O. flare: a warm wash over the whole stage while it burns.
    if (this.koFlash > 0) {
      ctx.fillStyle = `rgba(255, 190, 80, ${this.koFlash * 0.16})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    void time;
  }

  ridge(ctx, x0, baseY, width, height, peaks) {
    ctx.beginPath();
    ctx.moveTo(x0, baseY + 120);
    let x = x0;
    for (let i = 0; i < peaks; i += 1) {
      ctx.lineTo(x + width / 2, baseY - height * (0.7 + (i % 2) * 0.3));
      ctx.lineTo(x + width, baseY);
      x += width;
    }
    ctx.lineTo(x, baseY + 120);
    ctx.closePath();
    ctx.fill();
  }

  lantern(ctx, x, groundY) {
    ctx.fillStyle = '#3a2a2e';
    ctx.fillRect(x - 16, groundY - 86, 32, 10);
    ctx.fillRect(x - 12, groundY - 76, 24, 34);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x - 8, groundY - 70, 16, 22);
    ctx.fillStyle = '#3a2a2e';
    ctx.beginPath();
    ctx.moveTo(x - 20, groundY - 86);
    ctx.lineTo(x, groundY - 104);
    ctx.lineTo(x + 20, groundY - 86);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 6, groundY - 42, 12, 42);
    ctx.fillStyle = '#2c2023';
    ctx.fillRect(x - 22, groundY - 6, 44, 8);
  }
}
