// The gestures and actions the extension knows about, with their default pairing.
// The settings page is generated from these lists.
import type { ActionId, GestureBinding, GestureId, Settings } from "./types.ts";

export interface GestureInfo {
  id: GestureId;
  glyph: string;
  name: string;
  how: string;
  default: GestureBinding;
}

export const GESTURES: GestureInfo[] = [
  { id: "thumbsUp", glyph: "👍", name: "Thumbs up", how: "One thumb up", default: { action: "reaction", emoji: "👍" } },
  { id: "doubleThumbsUp", glyph: "👍👍", name: "Two thumbs up", how: "Both thumbs up", default: { action: "fireworks", emoji: "👍" } },
  { id: "thumbsDown", glyph: "👎", name: "Thumbs down", how: "One thumb down", default: { action: "rainCloud", emoji: "👎" } },
  { id: "peace", glyph: "✌️", name: "Peace sign", how: "One hand", default: { action: "balloons", emoji: "✌️" } },
  { id: "doublePeace", glyph: "✌️✌️", name: "Double peace", how: "Both hands", default: { action: "disco", emoji: "✌️" } },
  { id: "crossed", glyph: "🤞", name: "Fingers crossed", how: "Index and middle crossed", default: { action: "burst", emoji: "🤞" } },
  { id: "doubleCrossed", glyph: "🤞🤞", name: "Double crossed", how: "Both hands", default: { action: "emojiRain", emoji: "🍀" } },
  { id: "rock", glyph: "🤟", name: "Rock on", how: "Thumb, index and pinky out", default: { action: "lasers", emoji: "🤟" } },
  { id: "pointUp", glyph: "☝️", name: "Point up", how: "Index finger up, away from your face", default: { action: "spotlight", emoji: "☝️" } },
  { id: "heart", glyph: "🫶", name: "Heart hands", how: "Fingertips and thumbs touching", default: { action: "hearts", emoji: "❤️" } },
  { id: "jazzHands", glyph: "👐", name: "Jazz hands", how: "Both palms open, fingers up", default: { action: "sparkles", emoji: "✨" } },
  { id: "cry", glyph: "😭", name: "Crying", how: "Fists under both eyes", default: { action: "tears", emoji: "😭" } },
  { id: "middleFinger", glyph: "🖕", name: "Middle finger", how: "Censored while you hold it", default: { action: "censor", emoji: "🖕" } },
  { id: "doubleMiddleFinger", glyph: "🖕🖕", name: "Double middle finger", how: "Both hands", default: { action: "technicalDifficulties", emoji: "🖕" } },
  { id: "facepalm", glyph: "🤦", name: "Facepalm", how: "Open hand over your face", default: { action: "burst", emoji: "🤦" } },
  { id: "shush", glyph: "🤫", name: "Shush", how: "Finger to your lips", default: { action: "mute", emoji: "🤫" } },
  { id: "earCup", glyph: "👂", name: "Cup your ear", how: "Hand beside your ear, held 1s", default: { action: "unmute", emoji: "👂" } },
  { id: "fist", glyph: "✊", name: "Fist", how: "Closed fist, held 1.5s", default: { action: "off", emoji: "✊" } },
];

export interface ActionInfo {
  id: ActionId;
  name: string;
  group: "Meet" | "Effects" | "Emoji effects" | "";
  /** Which emoji input it takes, if any. */
  emoji?: "meet" | "any";
}

export const ACTIONS: ActionInfo[] = [
  { id: "reaction", name: "Meet reaction", group: "Meet", emoji: "meet" },
  { id: "mute", name: "Mute microphone", group: "Meet" },
  { id: "unmute", name: "Unmute microphone", group: "Meet" },
  { id: "balloons", name: "Balloons", group: "Effects" },
  { id: "bubbles", name: "Bubbles", group: "Effects" },
  { id: "censor", name: "Censored", group: "Effects" },
  { id: "codeRain", name: "Code rain", group: "Effects" },
  { id: "confetti", name: "Confetti", group: "Effects" },
  { id: "disco", name: "Disco", group: "Effects" },
  { id: "fireworks", name: "Fireworks", group: "Effects" },
  { id: "glitch", name: "Glitch", group: "Effects" },
  { id: "hearts", name: "Hearts", group: "Effects" },
  { id: "lasers", name: "Lasers", group: "Effects" },
  { id: "mathEquations", name: "Math equations", group: "Effects" },
  { id: "rainCloud", name: "Rain cloud", group: "Effects" },
  { id: "snow", name: "Snow", group: "Effects" },
  { id: "sparkles", name: "Sparkles", group: "Effects" },
  { id: "spotlight", name: "Spotlight", group: "Effects" },
  { id: "technicalDifficulties", name: "Technical difficulties", group: "Effects" },
  { id: "tears", name: "Tears", group: "Effects" },
  { id: "thoughtBubble", name: "Thought bubble", group: "Effects" },
  { id: "vignettePulse", name: "Vignette pulse", group: "Effects" },
  { id: "zoomPunch", name: "Zoom punch", group: "Effects" },
  { id: "burst", name: "Emoji burst", group: "Emoji effects", emoji: "any" },
  { id: "emojiRain", name: "Emoji rain", group: "Emoji effects", emoji: "any" },
  { id: "off", name: "Off", group: "" },
];

/** Meet's reaction bar, in its order. */
export const MEET_REACTIONS = ["💖", "👍", "🎉", "👏", "😂", "😮", "😢", "🤔", "👎"];

const ACTION_IDS = new Set<string>(ACTIONS.map((a) => a.id));

export function defaultSettings(): Settings {
  return {
    enabled: true,
    gestures: Object.fromEntries(GESTURES.map((g) => [g.id, { ...g.default }])) as Settings["gestures"],
  };
}

/**
 * Accepts anything read from storage, including the v0.1 shape where each
 * gesture was a boolean, and returns complete, valid settings.
 */
export function normalizeSettings(stored: unknown): Settings {
  const out = defaultSettings();
  if (!stored || typeof stored !== "object") return out;
  const s = stored as { enabled?: unknown; gestures?: Record<string, unknown> };
  if (typeof s.enabled === "boolean") out.enabled = s.enabled;
  for (const g of GESTURES) {
    const v = s.gestures?.[g.id];
    if (v === false) {
      out.gestures[g.id] = { ...g.default, action: "off" };
    } else if (v && typeof v === "object") {
      const b = v as Partial<GestureBinding>;
      out.gestures[g.id] = {
        action: typeof b.action === "string" && ACTION_IDS.has(b.action) ? b.action : g.default.action,
        emoji: typeof b.emoji === "string" && b.emoji.trim() ? b.emoji.trim() : g.default.emoji,
      };
    }
  }
  return out;
}
