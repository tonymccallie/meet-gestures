/** Set by build.mjs from MG_DEBUG. */
declare const __MG_DEBUG__: boolean;

// Chrome's insertable streams for media (not in TypeScript's DOM lib).
declare class MediaStreamTrackProcessor<T = VideoFrame> {
  constructor(init: { track: MediaStreamTrack; maxBufferSize?: number });
  readonly readable: ReadableStream<T>;
}

declare class MediaStreamTrackGenerator<T = VideoFrame> extends MediaStreamTrack {
  constructor(init: { kind: "video" | "audio" });
  readonly writable: WritableStream<T>;
}
