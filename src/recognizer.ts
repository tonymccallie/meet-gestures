// Runs inside a hidden chrome-extension:// iframe on the Meet page. Loading MediaPipe
// here, rather than in the page, keeps its WASM and model loads under the extension's
// CSP instead of Meet's (which allows neither).
import { FaceDetector, FilesetResolver, GestureRecognizer } from "@mediapipe/tasks-vision";
import { boundingBox, classifyFrame, GestureEngine } from "./gestures.ts";
import { BRIDGE_TAG, type Box, type FromRecognizer, type HandObservation, type ToRecognizer } from "./types.ts";

const asset = (path: string) => chrome.runtime.getURL(path);

let gestures: GestureRecognizer | null = null;
let faces: FaceDetector | null = null;
const engine = new GestureEngine();
let lastTimestamp = 0;

async function load(delegate: "GPU" | "CPU") {
  const fileset = await FilesetResolver.forVisionTasks(asset("wasm"));
  const g = await GestureRecognizer.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: asset("models/gesture_recognizer.task"), delegate },
    runningMode: "VIDEO",
    numHands: 2,
  });
  const f = await FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: asset("models/blaze_face_short_range.tflite"), delegate },
    runningMode: "VIDEO",
  });
  return { g, f };
}

async function init(): Promise<void> {
  try {
    ({ g: gestures, f: faces } = await load("GPU"));
  } catch (err) {
    console.warn("[meet-gestures] GPU delegate failed, falling back to CPU", err);
    ({ g: gestures, f: faces } = await load("CPU"));
  }
}

function recognize(msg: ToRecognizer): FromRecognizer {
  if (!gestures || !faces) return { type: "frame-done", gesture: null, scene: { face: null, hands: [] } };

  const image = new ImageData(new Uint8ClampedArray(msg.buffer), msg.width, msg.height);
  // Both tasks require strictly increasing timestamps.
  const now = Math.max(performance.now(), lastTimestamp + 1);
  lastTimestamp = now;

  const g = gestures.recognizeForVideo(image, now);
  const hands: HandObservation[] = g.landmarks.map((landmarks, i) => {
    const top = g.gestures[i]?.[0];
    return {
      gesture: top?.categoryName ?? "None",
      score: top?.score ?? 0,
      landmarks: landmarks.map(({ x, y }) => ({ x, y })),
    };
  });

  let face: Box | null = null;
  const box = faces.detectForVideo(image, now).detections[0]?.boundingBox;
  if (box) {
    face = {
      minX: box.originX / msg.width,
      minY: box.originY / msg.height,
      maxX: (box.originX + box.width) / msg.width,
      maxY: (box.originY + box.height) / msg.height,
    };
  }

  const result = engine.process({ hands, face, time: now });
  return {
    type: "frame-done",
    gesture: result.gesture,
    ...(__MG_DEBUG__ && { debug: describeHands(g.gestures, classifyFrame(hands, result.face)) }),
    // Positions for effects that follow you.
    scene: { face: result.face, hands: hands.map((h) => boundingBox(h.landmarks)) },
  };
}

/** e.g. "Thumb_Up .9 (None .1) | Closed_Fist .6 (Thumb_Up .3) -> thumbsUp" */
function describeHands(perHand: { categoryName: string; score: number }[][], label: string | null): string {
  const fmt = (c?: { categoryName: string; score: number }) => (c ? `${c.categoryName} ${c.score.toFixed(1).replace(/^0/, "")}` : "");
  const hands = perHand.map((cats) => `${fmt(cats[0])}${cats[1] ? ` (${fmt(cats[1])})` : ""}`);
  return `${hands.join(" | ") || "no hands"} -> ${label ?? "-"}`;
}

function attach(port: MessagePort): void {
  const send = (m: FromRecognizer) => port.postMessage(m);
  port.onmessage = (e: MessageEvent<ToRecognizer>) => {
    if (e.data?.type !== "frame") return;
    try {
      send(recognize(e.data));
    } catch (err) {
      console.error("[meet-gestures] recognition failed", err);
      send({ type: "frame-done", gesture: null, scene: { face: null, hands: [] } });
    }
  };
  init().then(
    () => send({ type: "ready" }),
    (err) => send({ type: "error", message: String(err) }),
  );
}

// The isolated content script hands us one end of a MessageChannel; the page's
// main-world script holds the other end and sends frames over it.
window.addEventListener("message", function onPort(e: MessageEvent) {
  if (e.source !== window.parent || e.data?.[BRIDGE_TAG] !== true || e.data.type !== "port") return;
  const port = e.ports[0];
  if (!port) return;
  window.removeEventListener("message", onPort);
  attach(port);
});
