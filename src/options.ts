// Settings page, shown both as the toolbar popup and as the extension's options page.
// Changes save immediately; the Meet tab picks them up through chrome.storage.onChanged.
import { loadSettings, saveSettings } from "./settings.ts";
import { DEFAULT_SETTINGS, type Settings } from "./types.ts";

const enabled = document.getElementById("enabled") as HTMLInputElement;
const fieldset = document.getElementById("gestures") as HTMLFieldSetElement;
const toggles = [...document.querySelectorAll<HTMLInputElement>("input[data-gesture]")];

let settings: Settings = DEFAULT_SETTINGS;

function render(): void {
  enabled.checked = settings.enabled;
  fieldset.disabled = !settings.enabled;
  for (const t of toggles) {
    t.checked = settings.gestures[t.dataset.gesture as keyof Settings["gestures"]] ?? true;
  }
}

async function save(): Promise<void> {
  settings = {
    enabled: enabled.checked,
    gestures: {
      ...settings.gestures,
      ...Object.fromEntries(toggles.map((t) => [t.dataset.gesture!, t.checked])),
    },
  };
  render();
  await saveSettings(settings);
}

enabled.addEventListener("change", save);
for (const t of toggles) t.addEventListener("change", save);

loadSettings().then((s) => {
  settings = s;
  render();
});
