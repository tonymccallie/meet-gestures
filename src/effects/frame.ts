// Effects that rework the camera image itself rather than drawing over it.
import type { Box, Scene } from "../types.ts";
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

/**
 * Pixelates a hand showing a middle finger, with a "CENSORED" bar, for as long as
 * it stays up. Triggered by any other gesture, it censors your face for a moment.
 */
export class Censor implements Effect {
  readonly transformsFrame = true;
  private static readonly MIN_MS = 1200;
  /** Keep covering this long after the finger was last seen, to ride out missed frames. */
  private static readonly LINGER_MS = 500;
  private static readonly FACE_MS = 2500;
  private static readonly MAX_MS = 60_000;
  private cache: { canvas?: OffscreenCanvas } = {};
  private tiny?: OffscreenCanvas;
  private boxes: Box[] = [];
  private lastSeen = 0;
  private usedHand = false;

  draw(ctx: Ctx, w: number, h: number, t: number, scene: Scene): boolean {
    if (scene.middleFingers.length) {
      this.boxes = scene.middleFingers;
      this.lastSeen = t;
      this.usedHand = true;
    }
    if (this.usedHand) {
      if (t > Censor.MAX_MS || (t > Censor.MIN_MS && t - this.lastSeen > Censor.LINGER_MS)) return false;
    } else {
      if (t > Censor.FACE_MS) return false;
      this.boxes = [scene.face ?? { minX: 0.38, minY: 0.18, maxX: 0.62, maxY: 0.62 }];
    }
    const snap = snapshot(ctx, w, h, this.cache);
    for (const box of this.boxes) this.censor(ctx, snap, w, h, box);
    return true;
  }

  private censor(ctx: Ctx, snap: OffscreenCanvas, w: number, h: number, box: Box): void {
    // Generous margins: the box lags the hand slightly.
    const pad = this.usedHand ? 0.35 : 0.15;
    const bw = (box.maxX - box.minX) * w, bh = (box.maxY - box.minY) * h;
    const x = Math.max(0, box.minX * w - bw * pad), y = Math.max(0, box.minY * h - bh * pad);
    const rw = Math.min(w - x, bw * (1 + pad * 2)), rh = Math.min(h - y, bh * (1 + pad * 2));
    if (rw < 2 || rh < 2) return;

    // Mosaic: shrink the region to a few blocks, then scale back up without smoothing.
    const block = Math.max(8, Math.round(Math.min(w, h) / 28));
    const cols = Math.max(1, Math.round(rw / block)), rows = Math.max(1, Math.round(rh / block));
    if (!this.tiny || this.tiny.width !== cols || this.tiny.height !== rows) this.tiny = new OffscreenCanvas(cols, rows);
    const tc = this.tiny.getContext("2d")!;
    tc.drawImage(snap, x, y, rw, rh, 0, 0, cols, rows);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.tiny, 0, 0, cols, rows, x, y, rw, rh);
    ctx.imageSmoothingEnabled = true;

    // The bar.
    const barH = Math.max(18, Math.min(rh * 0.28, h * 0.07));
    const barW = Math.max(rw * 1.1, barH * 5.2);
    const cx = x + rw / 2, cy = y + rh / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.12);
    ctx.fillStyle = "#000";
    ctx.fillRect(-barW / 2, -barH / 2, barW, barH);
    ctx.fillStyle = "#fff";
    ctx.font = `900 ${Math.round(barH * 0.62)}px "Arial Black","Helvetica Neue",Arial,sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CENSORED", 0, barH * 0.04, barW * 0.9);
    ctx.restore();
  }
}

/** The video cuts to TV color bars and a "please stand by" card, with static in and out. */
export class TechnicalDifficulties implements Effect {
  private static readonly DURATION = 3200;
  private static readonly STATIC_MS = 220;

  draw(ctx: Ctx, w: number, h: number, t: number): boolean {
    if (t > TechnicalDifficulties.DURATION) return false;
    const end = TechnicalDifficulties.DURATION - t;
    const S = TechnicalDifficulties.STATIC_MS;
    if (t < S || end < S) {
      staticNoise(ctx, w, h, t < S ? t / S : end / S);
      return true;
    }
    colorBars(ctx, w, h);

    // The card.
    const cw = w * 0.62, ch = h * 0.26;
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.fillRect((w - cw) / 2, (h - ch) / 2, cw, ch);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(2, h * 0.006);
    ctx.strokeRect((w - cw) / 2 + h * 0.012, (h - ch) / 2 + h * 0.012, cw - h * 0.024, ch - h * 0.024);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(ch * 0.2)}px "Courier New",Courier,monospace`;
    ctx.fillText("WE'RE EXPERIENCING", w / 2, h / 2 - ch * 0.2, cw * 0.9);
    ctx.fillText("TECHNICAL DIFFICULTIES", w / 2, h / 2 + ch * 0.02, cw * 0.9);
    // Blinking "please stand by".
    if (Math.floor(t / 500) % 2 === 0) {
      ctx.font = `${Math.round(ch * 0.15)}px "Courier New",Courier,monospace`;
      ctx.fillText("PLEASE STAND BY", w / 2, h / 2 + ch * 0.27, cw * 0.9);
    }
    return true;
  }
}

/** Classic color bars: seven bars, a reversed strip, and a dark base row. */
function colorBars(ctx: Ctx, w: number, h: number): void {
  const top = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
  const mid = ["#0000c0", "#131313", "#c000c0", "#131313", "#00c0c0", "#131313", "#c0c0c0"];
  const bw = w / 7;
  top.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * bw, 0, bw + 1, h * 0.67); });
  mid.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * bw, h * 0.67, bw + 1, h * 0.08); });
  const base = [["#00214c", 1.25], ["#ffffff", 1.25], ["#32006a", 1.25], ["#131313", 1.25], ["#090909", 0.67], ["#131313", 0.67], ["#1d1d1d", 0.66]] as const;
  let x = 0;
  for (const [c, span] of base) {
    ctx.fillStyle = c;
    ctx.fillRect(x, h * 0.75, bw * span + 1, h * 0.25);
    x += bw * span;
  }
}

/** Gray static over the frame; `amount` 0..1 is how much of the picture it hides. */
function staticNoise(ctx: Ctx, w: number, h: number, amount: number): void {
  ctx.fillStyle = `rgba(20,20,20,${0.4 + 0.6 * amount})`;
  ctx.fillRect(0, 0, w, h);
  const cell = Math.max(3, Math.round(Math.min(w, h) / 90));
  const n = Math.round((w * h) / (cell * cell) * 0.35);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(Math.random() * 255);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.floor(Math.random() * w / cell) * cell, Math.floor(Math.random() * h / cell) * cell, cell, cell);
  }
}
