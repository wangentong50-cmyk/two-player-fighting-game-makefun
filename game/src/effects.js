// Juice: hit sparks, dust, floating damage numbers, screen shake and
// hit-stop. All of it is drawn from the same seeded random stream the stage
// uses, so a scripted screenshot replays identically.
import { mulberry32 } from './config.js';

export class Effects {
  constructor(seed = 1234) {
    this.random = mulberry32(seed);
    this.particles = [];
    this.texts = [];
    this.shakeAmount = 0;
    this.hitstopFrames = 0;
    this.flashValue = 0;
  }

  spark(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = this.random() * Math.PI * 2;
      const speed = 2 + this.random() * 6;
      this.particles.push({
        kind: 'spark', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1,
        life: 10 + this.random() * 10, max: 20, color,
        size: 2 + this.random() * 3,
      });
    }
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = this.random() * Math.PI * 2;
      const speed = 3 + this.random() * 9;
      this.particles.push({
        kind: 'burst', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2,
        life: 16 + this.random() * 14, max: 30, color,
        size: 3 + this.random() * 4,
      });
    }
  }

  dust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        kind: 'dust', x: x + (this.random() - 0.5) * 40, y: y - this.random() * 4,
        vx: (this.random() - 0.5) * 2, vy: -0.5 - this.random() * 1,
        life: 12 + this.random() * 10, max: 22, color: '#d8c9b0',
        size: 4 + this.random() * 5,
      });
    }
  }

  trail(x, y, color) {
    this.particles.push({
      kind: 'trail', x, y, vx: 0, vy: 0,
      life: 12, max: 12, color, size: 9,
    });
  }

  floatText(x, y, text, color) {
    this.texts.push({ x, y, text, color, life: 42, max: 42 });
  }

  shake(amount) { this.shakeAmount = Math.max(this.shakeAmount, amount); }
  hitstop(frames) { this.hitstopFrames = Math.max(this.hitstopFrames, frames); }
  // A KO whites the screen out for a blink, then it fades.
  flash() { this.flashValue = 1; }

  update() {
    if (this.hitstopFrames > 0) this.hitstopFrames -= 1;
    if (this.flashValue > 0) this.flashValue = Math.max(0, this.flashValue - 0.05);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= 1;
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === 'spark' || p.kind === 'burst') p.vy += 0.35;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i -= 1) {
      const t = this.texts[i];
      t.life -= 1;
      t.y -= 1.2;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    this.shakeAmount *= 0.82;
    if (this.shakeAmount < 0.3) this.shakeAmount = 0;
  }

  draw(ctx) {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6);
        ctx.stroke();
      } else if (p.kind === 'burst') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'trail') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      const a = Math.min(1, (t.life / t.max) * 2);
      ctx.globalAlpha = a;
      ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  shakeOffset() {
    if (this.shakeAmount <= 0) return { x: 0, y: 0 };
    return {
      x: (this.random() - 0.5) * this.shakeAmount * 2,
      y: (this.random() - 0.5) * this.shakeAmount * 2,
    };
  }
}
