// The on/off pill shown inside a meeting. Lives in a closed shadow root on <html>,
// so Meet's styles can't reach it and Meet's re-renders of <body> don't remove it.
import { GESTURES } from "./catalog.ts";
import type { GestureId } from "./types.ts";

export interface ControlHooks {
  onToggle(enabled: boolean): void;
}

const POSITION_KEY = "controlPosition";
/** Meeting URLs look like /abc-defg-hij. */
const IN_MEETING = /^\/[a-z]{3,}-[a-z]{3,}-[a-z]{3,}(\/|$)/;

const HAND_PATH = "M21 7.5a1.5 1.5 0 0 0-3 0V12h-.5V4.5a1.5 1.5 0 0 0-3 0V12H14V3a1.5 1.5 0 0 0-3 0v9h-.5V5.5a1.5 1.5 0 0 0-3 0v9.3l-2.4-2.2a1.6 1.6 0 0 0-2.2 2.3l4.5 5A6 6 0 0 0 11.8 22H15a6 6 0 0 0 6-6z";
const GEAR_PATH = "M18.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7 7 0 0 0-1.7-1L14 3h-4l-.4 2.9a7 7 0 0 0-1.7 1l-2.5-1-2 3.5L5.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7 7 0 0 0 1.7 1L10 21h4l.4-2.9a7 7 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z";

/** Builds elements without innerHTML, which Meet's Trusted Types policy may block. */
function h(tag: string, attrs: Record<string, string> = {}, ...children: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

function icon(d: string): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

const STYLE = `
:host { all: initial; }
.pill {
  position: fixed; z-index: 2147483647; display: flex; align-items: center; gap: 2px;
  height: 36px; padding: 0 4px; border-radius: 18px;
  background: rgba(32,33,36,.9); color: #e8eaed; box-shadow: 0 2px 8px rgba(0,0,0,.35);
  font: 500 13px/1 "Google Sans", Roboto, system-ui, sans-serif;
  cursor: grab; user-select: none; touch-action: none;
}
.pill.dragging { cursor: grabbing; }
button {
  all: unset; display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px;
  border-radius: 14px; cursor: pointer; white-space: nowrap;
}
button:hover { background: rgba(255,255,255,.08); }
button:focus-visible { outline: 2px solid #8ab4f8; outline-offset: 1px; }
svg { width: 18px; height: 18px; }
.toggle .icon { color: #8ab4f8; display: flex; }
.pill.off .toggle .icon { color: #9aa0a6; }
.pill.off .label { color: #9aa0a6; }
.gear { padding: 0 6px; color: #9aa0a6; }
.label { min-width: 22px; }
.flash .label { color: #fff; }
.panel {
  position: fixed; z-index: 2147483647; width: 480px; display: flex; flex-direction: column;
  border-radius: 12px; overflow: hidden; background: #202124;
  box-shadow: 0 8px 28px rgba(0,0,0,.5);
}
.panel[hidden] { display: none; }
.panel header {
  display: flex; align-items: center; justify-content: flex-end; height: 32px; padding: 0 4px;
  background: #2d2e31; cursor: grab;
}
.panel header button { height: 24px; width: 24px; padding: 0; justify-content: center; color: #e8eaed; font: 18px/1 system-ui, sans-serif; }
.panel iframe { border: 0; width: 100%; flex: 1; background: #fff; color-scheme: normal; }
@media (prefers-color-scheme: dark) { .panel iframe { background: #202124; } }
`;

export class PageControl {
  private host = document.createElement("meet-gestures-control");
  private pill: HTMLElement;
  private toggle: HTMLButtonElement;
  private label: HTMLElement;
  private enabled = true;
  private flashTimer = 0;
  private dragged = false;
  private panel: HTMLElement;
  private frame: HTMLIFrameElement | null = null;
  private readonly hooks: ControlHooks;

  constructor(hooks: ControlHooks) {
    this.hooks = hooks;
    const root = this.host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    this.label = h("span", { class: "label" }, "On");
    this.toggle = h("button", { class: "toggle", type: "button" }, h("span", { class: "icon" }, icon(HAND_PATH)), this.label) as HTMLButtonElement;
    const gear = h("button", { class: "gear", type: "button", title: "Gesture settings", "aria-label": "Gesture settings" }, icon(GEAR_PATH));
    this.pill = h("div", { class: "pill", role: "group", "aria-label": "Meet Gestures" }, this.toggle, gear);
    const close = h("button", { type: "button", title: "Close", "aria-label": "Close settings" }, "×");
    this.panel = h("div", { class: "panel", role: "dialog", "aria-label": "Meet Gestures settings", hidden: "" }, h("header", {}, close));
    root.append(style, this.pill, this.panel);
    close.addEventListener("click", () => this.closePanel());

    this.toggle.addEventListener("click", () => {
      if (this.dragged) return;
      this.setEnabled(!this.enabled);
      this.hooks.onToggle(this.enabled);
    });
    gear.addEventListener("click", () => {
      if (!this.dragged) this.togglePanel();
    });
    this.enableDragging();
    this.setEnabled(true);
    void this.restorePosition();

    // Show only inside a meeting; Meet navigates without reloading, so keep checking.
    // Re-attach if anything removes us.
    const sync = () => {
      const show = IN_MEETING.test(location.pathname);
      if (show && !this.host.isConnected) document.documentElement.appendChild(this.host);
      if (!show && this.host.isConnected) this.host.remove();
    };
    sync();
    setInterval(sync, 1000);
    window.addEventListener("resize", () => {
      this.clampIntoView();
      if (!this.panel.hidden) this.positionPanel();
    });
    // Close on Escape (the settings page forwards it from inside its frame) or a click elsewhere.
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.panel.hidden) this.closePanel();
    });
    window.addEventListener("message", (e) => {
      if (this.frame && e.source === this.frame.contentWindow && e.data?.type === "meet-gestures-close") this.closePanel();
    });
    window.addEventListener("pointerdown", (e) => {
      if (!this.panel.hidden && !e.composedPath().includes(this.host)) this.closePanel();
    });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.pill.classList.toggle("off", !enabled);
    this.toggle.setAttribute("aria-pressed", String(enabled));
    this.toggle.title = `Turn gestures ${enabled ? "off" : "on"} (Alt+Shift+G)`;
    if (!this.flashTimer) this.label.textContent = enabled ? "On" : "Off";
  }

  /** Briefly shows which gesture just fired. */
  flash(gesture: GestureId): void {
    const info = GESTURES.find((g) => g.id === gesture);
    if (!info) return;
    this.label.textContent = `${info.glyph} ${info.name}`;
    this.pill.classList.add("flash");
    clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => {
      this.flashTimer = 0;
      this.pill.classList.remove("flash");
      this.setEnabled(this.enabled);
      this.clampIntoView();
    }, 1600);
  }

  private togglePanel(): void {
    if (this.panel.hidden) this.openPanel();
    else this.closePanel();
  }

  private openPanel(): void {
    // Load the settings page on first open, and keep it for later opens.
    if (!this.frame) {
      this.frame = document.createElement("iframe");
      this.frame.src = chrome.runtime.getURL("options.html?embedded");
      this.frame.title = "Meet Gestures settings";
      this.panel.append(this.frame);
    }
    this.panel.hidden = false;
    this.positionPanel();
  }

  private closePanel(): void {
    this.panel.hidden = true;
    this.toggle.focus();
  }

  /** Next to the pill: above it if there's room, otherwise below; kept on screen. */
  private positionPanel(): void {
    const pill = this.pill.getBoundingClientRect();
    const height = Math.min(640, window.innerHeight - 24);
    this.panel.style.height = `${height}px`;
    const width = Math.min(480, window.innerWidth - 24);
    this.panel.style.width = `${width}px`;
    const above = pill.top - 8 - height;
    const top = above >= 12 ? above : Math.min(pill.bottom + 8, window.innerHeight - height - 12);
    const left = Math.min(Math.max(12, pill.left), window.innerWidth - width - 12);
    this.panel.style.top = `${Math.max(12, top)}px`;
    this.panel.style.left = `${left}px`;
  }

  private enableDragging(): void {
    let start: { x: number; y: number; left: number; top: number } | null = null;
    this.pill.addEventListener("pointerdown", (e) => {
      const r = this.pill.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      this.dragged = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!this.dragged && Math.hypot(dx, dy) < 5) return;
      if (!this.dragged) {
        this.dragged = true;
        this.pill.classList.add("dragging");
        this.pill.setPointerCapture?.(e.pointerId);
      }
      this.place(start.left + dx, start.top + dy);
    });
    window.addEventListener("pointerup", () => {
      if (!start) return;
      start = null;
      this.pill.classList.remove("dragging");
      if (this.dragged) {
        void this.savePosition();
        // Swallow the click that follows a drag, then allow clicks again.
        setTimeout(() => (this.dragged = false), 0);
      }
    });
  }

  private place(left: number, top: number): void {
    const r = this.pill.getBoundingClientRect();
    const maxLeft = window.innerWidth - Math.max(r.width, 80) - 4;
    const maxTop = window.innerHeight - Math.max(r.height, 36) - 4;
    this.pill.style.left = `${Math.min(Math.max(4, left), maxLeft)}px`;
    this.pill.style.top = `${Math.min(Math.max(4, top), maxTop)}px`;
  }

  private clampIntoView(): void {
    const r = this.pill.getBoundingClientRect();
    this.place(r.left, r.top);
  }

  private async restorePosition(): Promise<void> {
    const stored = (await chrome.storage.local.get(POSITION_KEY))[POSITION_KEY] as { x: number; y: number } | undefined;
    // Default: bottom left, above Meet's control bar.
    const x = stored ? stored.x * window.innerWidth : 16;
    const y = stored ? stored.y * window.innerHeight : window.innerHeight - 140;
    this.place(x, y);
  }

  private async savePosition(): Promise<void> {
    const r = this.pill.getBoundingClientRect();
    // Stored as fractions, so it lands in the same place at another window size.
    await chrome.storage.local.set({ [POSITION_KEY]: { x: r.left / window.innerWidth, y: r.top / window.innerHeight } });
  }
}
