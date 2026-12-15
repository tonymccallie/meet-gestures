import { defaultSettings, normalizeSettings, serializeSettings } from "./catalog.ts";
import type { MeetingPresets, Settings } from "./types.ts";

const MEETINGS_KEY = "meetingPresets";

/** Reads settings, filling in defaults and upgrading older stored shapes. */
export async function loadSettings(): Promise<Settings> {
  return normalizeSettings(await chrome.storage.sync.get(null));
}

export async function saveSettings(settings: Settings): Promise<void> {
  const existing = Object.keys(await chrome.storage.sync.get(null));
  const { set, remove } = serializeSettings(settings, existing);
  await chrome.storage.sync.set(set);
  if (remove.length) await chrome.storage.sync.remove(remove);
}

export async function loadMeetingPresets(): Promise<MeetingPresets> {
  const v = (await chrome.storage.local.get(MEETINGS_KEY))[MEETINGS_KEY];
  return v && typeof v === "object" ? (v as MeetingPresets) : {};
}

/** Remembers `presetId` for a meeting; null goes back to following the default. */
export async function setMeetingPreset(meeting: string, presetId: string | null): Promise<void> {
  const all = await loadMeetingPresets();
  if (presetId) all[meeting] = presetId;
  else delete all[meeting];
  await chrome.storage.local.set({ [MEETINGS_KEY]: all });
}

export { defaultSettings };
