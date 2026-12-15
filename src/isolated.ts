// Isolated-world content script: the only page-side script with chrome.* APIs.
// It injects the recognizer iframe, wires a MessageChannel between it and the
// main-world script, and relays settings from chrome.storage.
import { loadSettings } from "./settings.ts";
import { BRIDGE_TAG, DEFAULT_SETTINGS, type BridgeMessage, type Settings } from "./types.ts";

let mainReady = false;
let mainPort: MessagePort | null = null;
let settings: Settings = DEFAULT_SETTINGS;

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

function injectRecognizer(): void {
  const frame = document.createElement("iframe");
  frame.src = chrome.runtime.getURL("recognizer.html");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  // Not display:none, which can stop the frame from getting a GPU context.
  frame.style.cssText =
    "position:fixed;width:1px;height:1px;left:-10px;top:-10px;border:0;opacity:0;pointer-events:none;";
  frame.addEventListener("load", () => {
    const channel = new MessageChannel();
    frame.contentWindow?.postMessage({ [BRIDGE_TAG]: true, type: "port" }, "*", [channel.port1]);
    mainPort = channel.port2;
    flush();
  });
  document.body.appendChild(frame);
}

window.addEventListener("message", (e: MessageEvent) => {
  if (e.source !== window || e.data?.[BRIDGE_TAG] !== true) return;
  if (e.data.type === "main-hello") {
    mainReady = true;
    flush();
  }
});
// In case the main-world script loaded first and its hello went unheard.
toMain({ [BRIDGE_TAG]: true, type: "isolated-hello" });

async function refreshSettings(): Promise<void> {
  settings = await loadSettings();
  flush();
}
void refreshSettings();
chrome.storage.onChanged.addListener((_changes, area) => {
  if (area === "sync") void refreshSettings();
});

if (document.body) injectRecognizer();
else document.addEventListener("DOMContentLoaded", injectRecognizer, { once: true });
