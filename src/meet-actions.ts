// Everything that touches Meet's DOM lives here. Meet changes its UI often; when an
// action stops working, these label patterns are the first place to look.
// Matching is on aria-label, which is more stable than Meet's generated class names.
// Labels are English-only for now.

const LABELS = {
  reactionsToggle: /^(send a reaction|reactions|show reactions)/i,
  micOn: /^turn off microphone/i, // shown while the mic is live
  micOff: /^turn on microphone/i, // shown while muted
};

function findButton(label: RegExp, root: ParentNode = document): HTMLElement | null {
  const candidates = root.querySelectorAll<HTMLElement>('button[aria-label], [role="button"][aria-label]');
  for (const el of candidates) {
    if (label.test(el.getAttribute("aria-label") ?? "") && el.offsetParent !== null) return el;
  }
  return null;
}

/** Polls for a button, since Meet renders panels asynchronously. */
async function waitForButton(label: RegExp, timeoutMs = 1200): Promise<HTMLElement | null> {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const el = findButton(label);
    if (el) return el;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

export type ActionResult = "done" | "already" | "unavailable";

/** Mutes or unmutes by clicking Meet's microphone button; does nothing if already there. */
export function setMicrophone(muted: boolean): ActionResult {
  const already = findButton(muted ? LABELS.micOff : LABELS.micOn);
  if (already) return "already";
  const btn = findButton(muted ? LABELS.micOn : LABELS.micOff);
  if (!btn) return "unavailable";
  btn.click();
  return "done";
}

/**
 * Sends a Meet reaction, opening the reactions bar if needed. Meet labels each
 * reaction button with its emoji; `name` optionally matches a spelled-out label too.
 */
export async function sendReaction(emoji: string, name?: RegExp): Promise<ActionResult> {
  const label = new RegExp(`^(${escape(emoji)}${name ? `|${name.source}` : ""})`, "i");
  let btn = findButton(label);
  let opened: HTMLElement | null = null;

  if (!btn) {
    opened = findButton(LABELS.reactionsToggle);
    if (!opened) return "unavailable";
    opened.click();
    btn = await waitForButton(label);
  }
  btn?.click();
  // Leave Meet's UI as we found it.
  if (opened) setTimeout(() => findButton(LABELS.reactionsToggle)?.click(), 300);
  return btn ? "done" : "unavailable";
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
