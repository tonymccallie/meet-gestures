// Effects that rework the camera image itself rather than drawing over it.
import type { Scene } from "../types.ts";
import { clamp01, easeOutCubic, facePx, rand, snapshot, type Ctx, type Effect } from "./core.ts";

/** A sudden dramatic zoom onto your face, a beat of hold, then back out. */
export class ZoomPunch implements Effect {
  readonly transformsFrame = true;
  private static readonly DURATION = 1500;
  private cache: { canvas?: OffscreenCanvas } = {};

  draw(ctx: Ctx, w: number, h: number, t: number, scene: Scene): boolean {
    if (t > ZoomPunch.DURATION) return false;
    const zin = easeOutCubic(t / 140);
    const zout = easeOutCubic((t - 1100) / 400);
    const z = 1 + 0.8 * (zin - zout);
    const f = facePx(scene, w, h);
    const sw = w / z, sh = h / z;
    // Keep the crop inside the frame.
    const sx = Math.min(w - sw, Math.max(0, f.x - sw / 2));
    const sy = Math.min(h - sh, Math.max(0, f.y - sh / 2));
    // Shake on impact.
    const shake = t < 300 ? (1 - t / 300) * h * 0.012 : 0;
    const snap = snapshot(ctx, w, h, this.cache);
    ctx.drawImage(snap, sx, sy, sw, sh, rand(-shake, shake), rand(-shake, shake), w, h);
    // Darkened edges while zoomed, for drama.
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${0.5 * (z - 1) / 0.8})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return true;
  }
}

/** A short burst of digital glitch: color channels split, rows slip sideways, scanlines. */
export class Glitch implements Effect {
  readonly transformsFrame = true;
  private static readonly DURATION = 1100;
  private snap: { canvas?: OffscreenCanvas } = {};
  private red?: OffscreenCanvas;
  private cyan?: OffscreenCanvas;

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    if (t > Glitch.DURATION) return false;
    // Glitches come in stutters, not continuously.
    const intensity = clamp01(1 - t / Glitch.DURATION) * (Math.random() < 0.7 ? 1 : 0.15);
    const snap = snapshot(ctx, w, h, this.snap);

    // Split into red and cyan copies, then add them back offset from each other.
    this.red = this.channel(this.red, snap, w, h, "#ff0000");
    this.cyan = this.channel(this.cyan, snap, w, h, "#00ffff");
    const dx = intensity * w * 0.025;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.cyan, -dx, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(this.red, dx, 0);
    ctx.globalCompositeOperation = "source-over";

    // Rows that slip sideways.
    for (let i = Math.round(intensity * 10); i > 0; i--) {
      const y = rand(0, h), bh = rand(h * 0.01, h * 0.06);
      ctx.drawImage(snap, 0, y, w, bh, rand(-1, 1) * w * 0.1 * intensity, y, w, bh);
    }
    // A few blocks of solid noise color.
    for (let i = Math.round(intensity * 4); i > 0; i--) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? "255,0,140" : "0,255,220"},0.35)`;
      ctx.fillRect(rand(0, w), rand(0, h), rand(w * 0.03, w * 0.2), rand(h * 0.005, h * 0.03));
    }
    // Scanlines.
    ctx.fillStyle = `rgba(0,0,0,${0.18 * intensity})`;
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    return true;
  }

  private channel(target: OffscreenCanvas | undefined, src: OffscreenCanvas, w: number, h: number, color: string): OffscreenCanvas {
    const c = target && target.width === w && target.height === h ? target : new OffscreenCanvas(w, h);
    const x = c.getContext("2d")!;
    x.globalCompositeOperation = "copy";
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = "multiply";
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
    return c;
  }
}
