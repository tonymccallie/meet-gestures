// Service worker: opens the settings page for the in-meeting control, and handles
// the Alt+Shift+G shortcut. Content scripts can't do either themselves.
import { loadSettings, saveSettings } from "./settings.ts";

chrome.runtime.onMessage.addListener((msg: unknown) => {
  if ((msg as { type?: string })?.type === "open-settings") void chrome.runtime.openOptionsPage();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-gestures") return;
  const settings = await loadSettings();
  settings.enabled = !settings.enabled;
  await saveSettings(settings);
});
