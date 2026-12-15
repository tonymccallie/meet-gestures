import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyFrame, GestureEngine, Stabilizer, DEFAULT_STABILIZER } from "../src/gestures.ts";
import type { Box, GestureId, HandObservation, Point } from "../src/types.ts";

/** A fake hand filling `box`, with the wrist at the bottom and fingertips at the top (or reversed). */
function hand(gesture: string, box: Box, opts: { score?: number; fingersDown?: boolean } = {}): HandObservation {
  const landmarks: Point[] = [];
  const cx = (box.minX + box.maxX) / 2;
  for (let i = 0; i < 21; i++) {
    // Spread points over the box so the bounding box matches.
    const t = i / 20;
    landmarks.push({ x: box.minX + (box.maxX - box.minX) * t, y: box.minY + (box.maxY - box.minY) * t });
  }
  const top = { x: cx, y: box.minY };
  const bottom = { x: cx, y: box.maxY };
  landmarks[0] = opts.fingersDown ? top : bottom; // wrist
  landmarks[12] = opts.fingersDown ? bottom : top; // middle fingertip
  return { gesture, score: opts.score ?? 0.9, landmarks };
}

const FACE: Box = { minX: 0.4, minY: 0.2, maxX: 0.6, maxY: 0.5 };
const OVER_FACE: Box = { minX: 0.38, minY: 0.18, maxX: 0.62, maxY: 0.48 };
const BESIDE_HEAD: Box = { minX: 0.1, minY: 0.1, maxX: 0.25, maxY: 0.35 };
const LOW: Box = { minX: 0.1, minY: 0.7, maxX: 0.25, maxY: 0.95 };

test("open palm over the face is a facepalm, not a raised hand", () => {
  assert.equal(classifyFrame([hand("Open_Palm", OVER_FACE)], FACE), "facepalm");
  assert.equal(classifyFrame([hand("None", OVER_FACE)], FACE), "facepalm");
});

test("open palm beside the head is a raised hand", () => {
  assert.equal(classifyFrame([hand("Open_Palm", BESIDE_HEAD)], FACE), "raiseHand");
});

test("open palm below the chin, or pointing down, is not a raised hand", () => {
  assert.equal(classifyFrame([hand("Open_Palm", LOW)], FACE), null);
  assert.equal(classifyFrame([hand("Open_Palm", BESIDE_HEAD, { fingersDown: true })], FACE), null);
});

test("raised hand works with no known face", () => {
  assert.equal(classifyFrame([hand("Open_Palm", LOW)], null), "raiseHand");
});

test("peace, double peace, thumbs up", () => {
  assert.equal(classifyFrame([hand("Victory", BESIDE_HEAD)], FACE), "peace");
  assert.equal(classifyFrame([hand("Victory", BESIDE_HEAD), hand("Victory", LOW)], FACE), "doublePeace");
  assert.equal(classifyFrame([hand("Thumb_Up", LOW)], FACE), "thumbsUp");
});

test("low-confidence gestures are ignored", () => {
  assert.equal(classifyFrame([hand("Thumb_Up", LOW, { score: 0.4 })], FACE), null);
});

/** Feeds `label` every 100ms from `from` to `to` and returns what fired. */
function feed(s: Stabilizer, label: GestureId | null, from: number, to: number): GestureId[] {
  const fired: GestureId[] = [];
  for (let t = from; t <= to; t += 100) {
    const g = s.push(label, t);
    if (g) fired.push(g);
  }
  return fired;
}

test("stabilizer fires once per hold, only after the hold time", () => {
  const s = new Stabilizer();
  assert.deepEqual(feed(s, "thumbsUp", 0, 300), []);
  assert.deepEqual(feed(s, "thumbsUp", 400, 3000), ["thumbsUp"]);
});

test("stabilizer ignores a brief flicker", () => {
  const s = new Stabilizer();
  assert.deepEqual(feed(s, "thumbsUp", 0, 200), []);
  assert.deepEqual(feed(s, null, 300, 400), []);
  assert.deepEqual(feed(s, "thumbsUp", 500, 700), []);
});

test("stabilizer refires only after release and cooldown", () => {
  const s = new Stabilizer();
  assert.deepEqual(feed(s, "thumbsUp", 0, 1000), ["thumbsUp"]);
  assert.deepEqual(feed(s, null, 1100, 1600), []);
  // Released, but still inside the 3s cooldown.
  assert.deepEqual(feed(s, "thumbsUp", 1700, 2900), []);
  assert.deepEqual(feed(s, "thumbsUp", 3000, 3500), ["thumbsUp"]);
});

test("peace held long enough to become double peace fires double peace first", () => {
  const s = new Stabilizer(DEFAULT_STABILIZER);
  const fired = [...feed(s, "peace", 0, 300), ...feed(s, "doublePeace", 400, 1500)];
  assert.deepEqual(fired, ["doublePeace"]);
});

test("engine remembers the face while the hand hides it", () => {
  const engine = new GestureEngine();
  const fired: (GestureId | null)[] = [];
  engine.process({ hands: [], face: FACE, time: 0 });
  for (let t = 100; t <= 1000; t += 100) {
    fired.push(engine.process({ hands: [hand("Open_Palm", OVER_FACE)], face: null, time: t }));
  }
  assert.deepEqual(fired.filter(Boolean), ["facepalm"]);
});
