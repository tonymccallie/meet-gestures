// Isolated-world content script: the only page-side script with chrome.* APIs.
// It injects the recognizer iframe, wires a MessageChannel between it and the
// main-world script, relays settings from chrome.storage, and shows the in-meeting control.
import { PageControl } from "./page-control.ts";
import { defaultSettings, loadSettings, saveSettings } from "./settings.ts";
import { BRIDGE_TAG, type BridgeMessage, type Settings } from "./types.ts";

let mainReady = false;
let mainPort: MessagePort | null = null;
let settings: Settings = defaultSettings();

function toMain(msg: BridgeMessage, transfer: Transferable[] = []): void {
  window.postMessage(msg, location.origin, transfer);
}

function flush(): void {
  if (!mainReady) return;
  toMain({ [BRIDGE_TAG]: true, type: "settings", settings });
  if (mainPort) {
    toMain({ [BRIDGE_TAG]: true, type: "port" }, [mainPort]);
    mainPort = null;
  }
}

let frame: HTMLIFrameElement | null = null;

function injectRecognizer(): void {
  frame = document.createElement("iframe");
  frame.src = chrome.runtime.getURL("recognizer.html");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  // Not display:none, which can stop the frame from getting a GPU context.
  frame.style.cssText =
    "position:fixed;width:1px;height:1px;left:-10px;top:-10px;border:0;opacity:0;pointer-events:none;";
  const current = frame;
  current.addEventListener("load", () => {
    const channel = new MessageChannel();
    current.contentWindow?.postMessage({ [BRIDGE_TAG]: true, type: "port" }, "*", [channel.port1]);
    mainPort = channel.port2;
    flush();
  });
  // On <html>, not <body>: Meet rebuilds the body when you join a call.
  document.documentElement.appendChild(current);
}

// Meet can still remove the frame; when it does, start a new one (and a new channel).
setInterval(() => {
  if (frame && !frame.isConnected) {
    console.debug("[meet-gestures] recognizer frame was removed; re-injecting");
    injectRecognizer();
  }
}, 2000);

window.addEventListener("message", (e: MessageEvent) => {
  if (e.source !== window || e.data?.[BRIDGE_TAG] !== true) return;
  if (e.data.type === "main-hello") {
    mainReady = true;
    flush();
  } else if (e.data.type === "fired") {
    control.flash(e.data.gesture);
  }
});
// In case the main-world script loaded first and its hello went unheard.
toMain({ [BRIDGE_TAG]: true, type: "isolated-hello" });

const control = new PageControl({
  onToggle: async (enabled) => {
    settings = await loadSettings();
    settings.enabled = enabled;
    await saveSettings(settings); // onChanged below relays it to the page
  },
  onOpenSettings: () => void chrome.runtime.sendMessage({ type: "open-settings" }),
});

async function refreshSettings(): Promise<void> {
  settings = await loadSettings();
  control.setEnabled(settings.enabled);
  flush();
}
void refreshSettings();
chrome.storage.onChanged.addListener((_changes, area) => {
  if (area === "sync") void refreshSettings();
});

if (document.body) injectRecognizer();
else document.addEventListener("DOMContentLoaded", injectRecognizer, { once: true });
