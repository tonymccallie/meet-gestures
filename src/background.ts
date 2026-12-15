// Service worker: handles the Alt+Shift+G shortcut, which content scripts can't register.
import { loadSettings, saveSettings } from "./settings.ts";

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-gestures") return;
  const settings = await loadSettings();
  settings.enabled = !settings.enabled;
  await saveSettings(settings);
});
