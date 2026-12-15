// Turns per-frame MediaPipe observations into discrete gesture events.
// Pure logic, no browser APIs, so it can be unit tested in Node.
import type { Box, FrameObservation, GestureId, HandObservation, Point } from "./types.ts";

// MediaPipe hand landmark indices.
const WRIST = 0;
const MIDDLE_TIP = 12;

const MIN_SCORE = 0.6;
/** Fraction of the face box a hand must cover to count as a facepalm. */
const FACEPALM_COVERAGE = 0.35;
/** How long a face box stays valid after the face was last seen (a hand over the face hides it). */
const FACE_MEMORY_MS = 3000;

export function boundingBox(points: Point[]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function area(b: Box): number {
  return Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);
}

function intersection(a: Box, b: Box): number {
  return area({
    minX: Math.max(a.minX, b.minX),
    minY: Math.max(a.minY, b.minY),
    maxX: Math.min(a.maxX, b.maxX),
    maxY: Math.min(a.maxY, b.maxY),
  });
}

/** Remembers the last face box, since covering your face hides it from the detector. */
export class FaceMemory {
  private box: Box | null = null;
  private seenAt = -Infinity;

  update(face: Box | null, time: number): Box | null {
    if (face) {
      this.box = face;
      this.seenAt = time;
    }
    return time - this.seenAt <= FACE_MEMORY_MS ? this.box : null;
  }
}

function coversFace(hand: HandObservation, face: Box | null): boolean {
  if (!face) return false;
  const faceArea = area(face);
  if (faceArea === 0) return false;
  return intersection(boundingBox(hand.landmarks), face) / faceArea >= FACEPALM_COVERAGE;
}

function isConfident(hand: HandObservation, gesture: string): boolean {
  return hand.gesture === gesture && hand.score >= MIN_SCORE;
}

/** Open palm held upright (fingers above the wrist), and not lower than the chin when a face is known. */
function isRaisedHand(hand: HandObservation, face: Box | null): boolean {
  if (!isConfident(hand, "Open_Palm")) return false;
  const box = boundingBox(hand.landmarks);
  const height = box.maxY - box.minY;
  const wrist = hand.landmarks[WRIST];
  const tip = hand.landmarks[MIDDLE_TIP];
  if (!wrist || !tip || height <= 0) return false;
  // Image y grows downward: fingers up means the tip is well above the wrist.
  if (wrist.y - tip.y < 0.5 * height) return false;
  if (face && box.minY > face.maxY) return false;
  return true;
}

/**
 * Classifies a single frame. Returns the strongest gesture present, or null.
 * `face` should be the remembered face box (see FaceMemory), not just this frame's.
 */
export function classifyFrame(hands: HandObservation[], face: Box | null): GestureId | null {
  // A flat hand (or one MediaPipe can't name) over the face.
  if (hands.some((h) => coversFace(h, face) && (h.gesture === "Open_Palm" || h.gesture === "None"))) {
    return "facepalm";
  }

  const free = hands.filter((h) => !coversFace(h, face));
  const peaces = free.filter((h) => isConfident(h, "Victory")).length;
  if (peaces >= 2) return "doublePeace";
  if (peaces === 1) return "peace";
  if (free.some((h) => isConfident(h, "Thumb_Up"))) return "thumbsUp";
  if (free.some((h) => isRaisedHand(h, face))) return "raiseHand";
  return null;
}

export interface StabilizerOptions {
  /** How long a gesture must be held before it fires, per gesture. */
  holdMs: Record<GestureId, number>;
  /** Minimum frames agreeing, so one slow frame can't satisfy the hold time alone. */
  minFrames: number;
  /** A fired gesture must be absent this long before it can fire again. */
  releaseMs: number;
  /** Minimum time between two firings of the same gesture. */
  cooldownMs: number;
}

export const DEFAULT_STABILIZER: StabilizerOptions = {
  holdMs: {
    thumbsUp: 450,
    facepalm: 500,
    raiseHand: 600,
    // Longer than doublePeace, so raising two hands one after the other
    // gives the second hand time to arrive.
    peace: 700,
    doublePeace: 450,
  },
  minFrames: 3,
  releaseMs: 400,
  cooldownMs: 3000,
};

/** Debounces per-frame labels into one event per deliberate gesture. */
export class Stabilizer {
  private candidate: GestureId | null = null;
  private candidateSince = 0;
  private candidateFrames = 0;
  private latched: GestureId | null = null;
  private latchedSeenAt = 0;
  private lastFired = new Map<GestureId, number>();
  private readonly opts: StabilizerOptions;

  constructor(opts: StabilizerOptions = DEFAULT_STABILIZER) {
    this.opts = opts;
  }

  push(label: GestureId | null, time: number): GestureId | null {
    if (this.latched) {
      if (label === this.latched) this.latchedSeenAt = time;
      else if (time - this.latchedSeenAt >= this.opts.releaseMs) this.latched = null;
    }

    if (label !== this.candidate) {
      this.candidate = label;
      this.candidateSince = time;
      this.candidateFrames = 1;
    } else {
      this.candidateFrames++;
    }

    const c = this.candidate;
    if (!c || c === this.latched) return null;
    if (this.candidateFrames < this.opts.minFrames) return null;
    if (time - this.candidateSince < this.opts.holdMs[c]) return null;
    if (time - (this.lastFired.get(c) ?? -Infinity) < this.opts.cooldownMs) return null;

    this.latched = c;
    this.latchedSeenAt = time;
    this.lastFired.set(c, time);
    return c;
  }
}

/** Full per-frame pipeline: remembered face, classification, debouncing. */
export class GestureEngine {
  private faces = new FaceMemory();
  private stabilizer: Stabilizer;

  constructor(opts?: StabilizerOptions) {
    this.stabilizer = new Stabilizer(opts);
  }

  process(frame: FrameObservation): GestureId | null {
    const face = this.faces.update(frame.face, frame.time);
    return this.stabilizer.push(classifyFrame(frame.hands, face), frame.time);
  }
}
