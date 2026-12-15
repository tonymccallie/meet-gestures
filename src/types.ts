export type GestureId = "thumbsUp" | "facepalm" | "raiseHand" | "peace" | "doublePeace";

export interface Settings {
  enabled: boolean;
  gestures: {
    thumbsUp: boolean;
    facepalm: boolean;
    raiseHand: boolean;
    peace: boolean;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  gestures: { thumbsUp: true, facepalm: true, raiseHand: true, peace: true },
};

/** Which settings toggle controls a gesture. */
export const GESTURE_SETTING: Record<GestureId, keyof Settings["gestures"]> = {
  thumbsUp: "thumbsUp",
  facepalm: "facepalm",
  raiseHand: "raiseHand",
  peace: "peace",
  doublePeace: "peace",
};

/** Normalized (0..1) axis-aligned box. */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Point {
  x: number;
  y: number;
}

/** One detected hand, as reduced from MediaPipe's output. */
export interface HandObservation {
  /** MediaPipe canned gesture name, e.g. "Thumb_Up", "Open_Palm", "Victory", "None". */
  gesture: string;
  score: number;
  /** 21 normalized landmarks (MediaPipe hand topology). */
  landmarks: Point[];
}

export interface FrameObservation {
  hands: HandObservation[];
  /** Face box seen in this frame, if any. */
  face: Box | null;
  /** Milliseconds, monotonic. */
  time: number;
}

// Messages over the MessagePort between the page (main world) and the recognizer iframe.
export type ToRecognizer = {
  type: "frame";
  width: number;
  height: number;
  buffer: ArrayBuffer;
};

export type FromRecognizer =
  | { type: "ready" }
  | { type: "error"; message: string }
  | { type: "frame-done"; gesture: GestureId | null };

// window.postMessage envelope between the isolated and main-world content scripts.
export const BRIDGE_TAG = "__meetGestures";
export type BridgeMessage =
  | { [BRIDGE_TAG]: true; type: "isolated-hello" }
  | { [BRIDGE_TAG]: true; type: "main-hello" }
  | { [BRIDGE_TAG]: true; type: "port" }
  | { [BRIDGE_TAG]: true; type: "settings"; settings: Settings }
  /** Fires a gesture as if it had been seen; for trying effects from the console. */
  | { [BRIDGE_TAG]: true; type: "simulate"; gesture: GestureId };
