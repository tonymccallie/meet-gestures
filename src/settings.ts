import { defaultSettings, normalizeSettings } from "./catalog.ts";
import type { Settings } from "./types.ts";

/** Reads settings, filling in defaults and upgrading older stored shapes. */
export async function loadSettings(): Promise<Settings> {
  return normalizeSettings(await chrome.storage.sync.get(null));
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ ...settings });
}

export { defaultSettings };
