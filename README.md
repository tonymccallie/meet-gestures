# Meet Gestures

A Chrome extension that recognizes hand gestures in Google Meet.

| Gesture | Action |
| --- | --- |
| Thumbs up | Sends a thumbs-up reaction in Meet (draws one into your video if the reaction bar isn't available) |
| Facepalm, an open hand over your face | Sends a facepalm reaction, or draws one into your video |
| Raised open palm | Raises your hand in Meet |
| Peace sign | Balloons rise across your video |
| Peace sign with both hands | Confetti |

Each gesture can be turned on or off from the toolbar popup (also available under the extension's Options).

Video is analyzed on your device; no frames leave the browser.

## Develop

```sh
npm install        # also downloads the MediaPipe models into static/
npm run dev        # rebuilds dist/ on change
npm test           # gesture logic unit tests
npm run typecheck
```

Load it at `chrome://extensions`: turn on Developer mode, click **Load unpacked**, and pick `dist/`. After a rebuild, click the extension's reload button and reload the Meet tab.

To try the effects without making gestures, run this in the Meet tab's console:

```js
postMessage({ __meetGestures: true, type: "simulate", gesture: "peace" }, location.origin)
// also: "doublePeace", "thumbsUp", "facepalm", "raiseHand"
```

Logs are under `[meet-gestures]` at the Verbose level.

## How it works

- **`src/main-world.ts`** runs in Meet's own JS context before Meet loads, and wraps `getUserMedia`. The camera track Meet receives is generated with insertable streams (`MediaStreamTrackProcessor` → transform → `MediaStreamTrackGenerator`). Frames pass through untouched unless an effect is running. About 10 times a second, a 320px copy goes to the recognizer.
- **`src/recognizer.ts`** runs in a hidden extension iframe, where MediaPipe's WASM and models are allowed to load (Meet's CSP blocks them in the page). It runs the gesture recognizer and a face detector, and returns at most one debounced gesture per frame.
- **`src/gestures.ts`** is the classification and debouncing logic: pure functions, unit tested. A facepalm is an open hand covering the last-known face box. The face box is remembered for 3s, because the hand hides the face.
- **`src/meet-actions.ts`** has every interaction with Meet's DOM, found by `aria-label`. **When Meet changes its UI, look here first.**
- **`src/isolated.ts`** is the content script that has `chrome.*` access. It injects the iframe, connects it to the main-world script with a `MessageChannel`, and relays settings.

## Known limits

- Meet's button labels are matched in English only.
- Meet mirrors your self-view, so effects with text or emoji look mirrored to you, but not to others.
- Gestures only work while your camera is on.

## Before publishing to the Chrome Web Store

- [ ] Verify the reaction and raise-hand labels against a live meeting
- [ ] Privacy policy (camera frames processed locally, settings in `chrome.storage.sync`, no data collected)
- [ ] Store screenshots and a 440×280 promo tile
- [ ] `npm run package` builds `meet-gestures.zip`

Models: MediaPipe Gesture Recognizer and BlazeFace short-range, Apache 2.0.
