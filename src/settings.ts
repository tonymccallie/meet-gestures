import { DEFAULT_SETTINGS, type Settings } from "./types.ts";

/** Reads settings, filling in defaults (including gestures added in later versions). */
export async function loadSettings(): Promise<Settings> {
  const s = (await chrome.storage.sync.get({ ...DEFAULT_SETTINGS })) as unknown as Settings;
  return { enabled: s.enabled, gestures: { ...DEFAULT_SETTINGS.gestures, ...s.gestures } };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ ...settings });
}
