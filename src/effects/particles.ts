// Effects made of many moving pieces that cross the whole frame.
import {
  clamp01, EMOJI_FONT, easeOutBack, envelope, PALETTE, pick, rand, shade,
  type Ctx, type Effect,
} from "./core.ts";

export class Balloons implements Effect {
  private balloons = Array.from({ length: 14 }, () => ({
    x: rand(0.05, 0.95),
    delay: rand(0, 900),
    duration: rand(2600, 3600),
    size: rand(0.06, 0.085),
    sway: rand(0.01, 0.03),
    phase: rand(0, Math.PI * 2),
    color: pick(PALETTE),
  }));

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    let alive = false;
    for (const b of this.balloons) {
      const p = (t - b.delay) / b.duration;
      if (p < 0) { alive = true; continue; }
      if (p > 1) continue;
      alive = true;

      const rx = b.size * h;
      const ry = rx * 1.2;
      const x = (b.x + Math.sin(p * 6 + b.phase) * b.sway) * w;
      const y = h + ry * 2 - p * (h + ry * 6);

      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = Math.max(1, h * 0.002);
      ctx.beginPath();
      ctx.moveTo(x, y + ry);
      ctx.quadraticCurveTo(x - Math.sin(p * 6 + b.phase) * rx * 0.6, y + ry * 2, x, y + ry * 3);
      ctx.stroke();

      ctx.fillStyle = shade(b.color, -0.15);
      ctx.beginPath();
      ctx.moveTo(x, y + ry * 0.95);
      ctx.lineTo(x - rx * 0.12, y + ry * 1.12);
      ctx.lineTo(x + rx * 0.12, y + ry * 1.12);
      ctx.closePath();
      ctx.fill();

      const g = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.4, rx * 0.1, x, y, ry * 1.1);
      g.addColorStop(0, shade(b.color, 0.35));
      g.addColorStop(0.5, b.color);
      g.addColorStop(1, shade(b.color, -0.25));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return alive;
  }
}

export class Confetti implements Effect {
  private static readonly DURATION = 4200;
  private pieces = Array.from({ length: 180 }, () => ({
    x: rand(0, 1),
    y: rand(-0.6, -0.02),
    vy: rand(0.22, 0.4),
    drift: rand(-0.04, 0.04),
    wobble: rand(0.01, 0.03),
    phase: rand(0, Math.PI * 2),
    spin: rand(4, 10),
    size: rand(0.008, 0.016),
    color: pick(PALETTE),
  }));

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    if (t > Confetti.DURATION) return false;
    const s = t / 1000;
    ctx.globalAlpha = clamp01((Confetti.DURATION - t) / 600);
    for (const c of this.pieces) {
      const x = (c.x + c.drift * s + Math.sin(s * 3 + c.phase) * c.wobble) * w;
      const y = (c.y + c.vy * s) * h;
      if (y < -20 || y > h + 20) continue;
      const size = c.size * w;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s * c.spin + c.phase);
      ctx.scale(1, Math.cos(s * c.spin * 1.3 + c.phase)); // tumbling
      ctx.fillStyle = c.color;
      ctx.fillRect(-size / 2, -size / 4, size, size / 2);
      ctx.restore();
    }
    return true;
  }
}

/** Bursts that bloom in the sky, trail glowing sparks, and fall away under gravity. */
export class Fireworks implements Effect {
  private static readonly DURATION = 5000;
  private static readonly LIFE = 2.1; // seconds per burst
  private static readonly HUES = [0, 30, 50, 120, 190, 220, 280, 320];
  private bursts = Array.from({ length: 8 }, (_, i) => {
    const hue = pick(Fireworks.HUES);
    // Some bursts are two-tone.
    const hue2 = Math.random() < 0.4 ? pick(Fireworks.HUES) : hue;
    return {
      x: rand(0.12, 0.88),
      y: rand(0.12, 0.45),
      at: i * 380 + rand(0, 180),
      size: rand(0.32, 0.46),
      sparks: Array.from({ length: 90 }, (_, k) => ({
        angle: (k / 90) * Math.PI * 2 + rand(-0.04, 0.04),
        speed: rand(0.75, 1),
        hue: k % 2 ? hue : hue2,
        glitter: Math.random() < 0.25,
      })),
    };
  });

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    if (t > Fireworks.DURATION) return false;
    // A slightly darker sky makes the bursts pop.
    ctx.fillStyle = `rgba(0,0,25,${0.3 * envelope(t, Fireworks.DURATION, 300, 900)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    const scale = Math.min(w, h);
    const width = Math.max(2, scale * 0.007);

    for (const b of this.bursts) {
      const sec = (t - b.at) / 1000;
      if (sec < 0 || sec > Fireworks.LIFE) continue;
      const fade = clamp01(1 - sec / Fireworks.LIFE);
      const cx = b.x * w, cy = b.y * h;
      const reach = b.size * scale;
      // Fast bloom that slows, with gravity pulling everything down.
      const at = (s: number, sp: { angle: number; speed: number }) => {
        const r = reach * sp.speed * (1 - Math.exp(-s * 3.5));
        return { x: cx + Math.cos(sp.angle) * r, y: cy + Math.sin(sp.angle) * r + 0.1 * scale * s * s };
      };

      // Flash and lingering glow at the center.
      const flash = Math.max(0, 1 - sec / 0.25);
      const glowR = reach * (0.35 + 0.5 * (1 - fade));
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      glow.addColorStop(0, `hsla(${b.sparks[0]!.hue},100%,85%,${0.25 * fade + 0.6 * flash})`);
      glow.addColorStop(1, `hsla(${b.sparks[0]!.hue},100%,60%,0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);

      for (const sp of b.sparks) {
        const head = at(sec, sp);
        const tail = at(Math.max(0, sec - 0.28), sp);
        const twinkle = sp.glitter ? 0.4 + 0.6 * Math.abs(Math.sin(sec * 40 + sp.angle * 9)) : 1;
        const a = fade * twinkle;
        // A trail that fades in from nothing to the spark's color.
        const trail = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        trail.addColorStop(0, `hsla(${sp.hue},100%,60%,0)`);
        trail.addColorStop(1, `hsla(${sp.hue},100%,65%,${a})`);
        ctx.strokeStyle = trail;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();
        ctx.fillStyle = `hsla(${sp.hue},100%,85%,${a})`;
        ctx.beginPath();
        ctx.arc(head.x, head.y, width * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return true;
  }
}

function heartPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 0.1, y + s * 0.25, x - s * 0.55, y + s * 0.05, x - s * 0.5, y - s * 0.2);
  ctx.bezierCurveTo(x - s * 0.45, y - s * 0.5, x - s * 0.05, y - s * 0.5, x, y - s * 0.2);
  ctx.bezierCurveTo(x + s * 0.05, y - s * 0.5, x + s * 0.45, y - s * 0.5, x + s * 0.5, y - s * 0.2);
  ctx.bezierCurveTo(x + s * 0.55, y + s * 0.05, x + s * 0.1, y + s * 0.25, x, y + s * 0.35);
  ctx.closePath();
}

export class Hearts implements Effect {
  private static readonly COLORS = ["#ff4d6d", "#ff8fab", "#e5383b", "#ffb3c6", "#c9184a"];
  private hearts = Array.from({ length: 22 }, () => ({
    x: rand(0.05, 0.95),
    delay: rand(0, 1400),
    duration: rand(2200, 3200),
    size: rand(0.06, 0.13),
    sway: rand(0.015, 0.04),
    phase: rand(0, Math.PI * 2),
    color: pick(Hearts.COLORS),
  }));

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    let alive = false;
    for (const ht of this.hearts) {
      const p = (t - ht.delay) / ht.duration;
      if (p < 0) { alive = true; continue; }
      if (p > 1) continue;
      alive = true;
      const s = ht.size * h * easeOutBack(Math.min(1, p * 5));
      const x = (ht.x + Math.sin(p * 7 + ht.phase) * ht.sway) * w;
      const y = h * (1.05 - p * 0.9);
      ctx.globalAlpha = clamp01((1 - p) * 2.5);
      const g = ctx.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2);
      g.addColorStop(0, shade(ht.color, 0.25));
      g.addColorStop(1, ht.color);
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(p * 5 + ht.phase) * 0.25);
      heartPath(ctx, 0, 0, s);
      ctx.fill();
      ctx.restore();
    }
    return alive;
  }
}

export class Snow implements Effect {
  private static readonly DURATION = 6500;
  private flakes = Array.from({ length: 170 }, () => ({
    x: rand(0, 1),
    y: rand(-1, 0),
    vy: rand(0.12, 0.25),
    size: rand(0.003, 0.009),
    sway: rand(0.005, 0.02),
    phase: rand(0, Math.PI * 2),
  }));

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    if (t > Snow.DURATION) return false;
    const s = t / 1000;
    const fade = Math.min(clamp01(t / 500), clamp01((Snow.DURATION - t) / 1200));
    ctx.fillStyle = "#ffffff";
    for (const f of this.flakes) {
      const y = (f.y + f.vy * s) * h;
      if (y < -10 || y > h + 10) continue;
      const x = (f.x + Math.sin(s * 1.5 + f.phase) * f.sway) * w;
      ctx.globalAlpha = fade * (0.55 + f.size * 40);
      ctx.beginPath();
      ctx.arc(x, y, f.size * h, 0, Math.PI * 2);
      ctx.fill();
    }
    // A drift settles along the bottom while it snows.
    const depth = h * 0.05 * clamp01(s / 4) * fade;
    if (depth > 1) {
      ctx.globalAlpha = 0.9 * fade;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= 12; i++) {
        const x = (i / 12) * w;
        ctx.lineTo(x, h - depth * (0.7 + 0.3 * Math.sin(i * 1.7)));
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    return true;
  }
}

export class Bubbles implements Effect {
  private bubbles = Array.from({ length: 24 }, () => ({
    x: rand(0.05, 0.95),
    delay: rand(0, 1500),
    duration: rand(2400, 3400),
    size: rand(0.03, 0.08),
    sway: rand(0.01, 0.03),
    phase: rand(0, Math.PI * 2),
    popAt: rand(0.55, 1),
    hue: rand(0, 360),
  }));

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    let alive = false;
    for (const b of this.bubbles) {
      const p = (t - b.delay) / b.duration;
      if (p < 0) { alive = true; continue; }
      const r = b.size * h;
      const x = (b.x + Math.sin(p * 6 + b.phase) * b.sway) * w;
      const y = h + r - p * (h * 0.95);
      if (p > b.popAt) {
        // Pop: a quick expanding ring.
        const q = (p - b.popAt) * b.duration / 220;
        if (q > 1) continue;
        alive = true;
        ctx.globalAlpha = 1 - q;
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.setLineDash([r * 0.2, r * 0.25]);
        ctx.beginPath();
        ctx.arc(x, y, r * (1 + q * 0.6), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      alive = true;
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.02)");
      g.addColorStop(0.8, `hsla(${b.hue + p * 120},90%,75%,0.25)`);
      g.addColorStop(1, `hsla(${b.hue + 60 + p * 120},90%,85%,0.6)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.4, y - r * 0.45, r * 0.18, r * 0.1, -0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    return alive;
  }
}

/** One big emoji that pops in and floats away, with a few small ones rising behind it. */
export class EmojiBurst implements Effect {
  private static readonly DURATION = 2200;
  private small = Array.from({ length: 7 }, () => ({
    x: rand(0.1, 0.9),
    delay: rand(0, 600),
    size: rand(0.07, 0.11),
    sway: rand(0.01, 0.03),
  }));
  private readonly emoji: string;

  constructor(emoji: string) {
    this.emoji = emoji;
  }

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    if (t > EmojiBurst.DURATION) return false;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const s of this.small) {
      const p = (t - s.delay) / (EmojiBurst.DURATION - s.delay);
      if (p < 0 || p > 1) continue;
      ctx.globalAlpha = 1 - p;
      ctx.font = `${Math.round(s.size * h)}px ${EMOJI_FONT}`;
      ctx.fillText(this.emoji, (s.x + Math.sin(p * 8) * s.sway) * w, h * (1.05 - p * 0.8));
    }

    const pop = easeOutBack(t / 350);
    const leave = clamp01((t - 1300) / 900);
    ctx.globalAlpha = 1 - leave;
    ctx.font = `${Math.max(1, Math.round(h * 0.3 * pop))}px ${EMOJI_FONT}`;
    ctx.fillText(this.emoji, w / 2, h * (0.55 - leave * 0.25));
    return true;
  }
}

export class EmojiRain implements Effect {
  private drops = Array.from({ length: 40 }, () => ({
    x: rand(0.02, 0.98),
    delay: rand(0, 1600),
    duration: rand(1500, 2300),
    size: rand(0.06, 0.12),
    spin: rand(-2, 2),
  }));
  private readonly emoji: string;

  constructor(emoji: string) {
    this.emoji = emoji;
  }

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    let alive = false;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const d of this.drops) {
      const p = (t - d.delay) / d.duration;
      if (p < 0) { alive = true; continue; }
      if (p > 1) continue;
      alive = true;
      const size = d.size * h;
      ctx.save();
      ctx.translate(d.x * w, -size + p * p * (h + size * 2)); // accelerating fall
      ctx.rotate(d.spin * p);
      ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`;
      ctx.fillText(this.emoji, 0, 0);
      ctx.restore();
    }
    return alive;
  }
}
