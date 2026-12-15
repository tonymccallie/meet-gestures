// Full-frame effects drawn into the outgoing video. All procedural, no image assets.

type Ctx = OffscreenCanvasRenderingContext2D;

export interface Effect {
  /** Draws the effect `t` ms after it started. Returns false once finished. */
  draw(ctx: Ctx, w: number, h: number, t: number): boolean;
}

const PALETTE = ["#ff4d6d", "#ffb703", "#4cc9f0", "#80ed99", "#b388ff", "#ff8fab", "#f77f00"];
const EMOJI_FONT = '"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutBack = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(clamp01((c + amount * 255) / 255) * 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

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

      // String, swinging opposite the sway.
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = Math.max(1, h * 0.002);
      ctx.beginPath();
      ctx.moveTo(x, y + ry);
      ctx.quadraticCurveTo(x - Math.sin(p * 6 + b.phase) * rx * 0.6, y + ry * 2, x, y + ry * 3);
      ctx.stroke();

      // Knot.
      ctx.fillStyle = shade(b.color, -0.15);
      ctx.beginPath();
      ctx.moveTo(x, y + ry * 0.95);
      ctx.lineTo(x - rx * 0.12, y + ry * 1.12);
      ctx.lineTo(x + rx * 0.12, y + ry * 1.12);
      ctx.closePath();
      ctx.fill();

      // Body, lit from the top left.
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
    ctx.globalAlpha = 1;
    return true;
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

  constructor(private readonly emoji: string) {}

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

    const pop = easeOutBack(clamp01(t / 350));
    const leave = clamp01((t - 1300) / 900);
    ctx.globalAlpha = 1 - leave;
    ctx.font = `${Math.round(h * 0.3 * pop)}px ${EMOJI_FONT}`;
    ctx.fillText(this.emoji, w / 2, h * (0.55 - leave * 0.25));
    ctx.globalAlpha = 1;
    return true;
  }
}

/** Holds the running effects and draws them each frame. */
export class EffectsLayer {
  private running: { effect: Effect; start: number }[] = [];

  add(effect: Effect): void {
    this.running.push({ effect, start: performance.now() });
  }

  get active(): boolean {
    return this.running.length > 0;
  }

  draw(ctx: Ctx, w: number, h: number): void {
    const now = performance.now();
    this.running = this.running.filter(({ effect, start }) => effect.draw(ctx, w, h, now - start));
  }
}
