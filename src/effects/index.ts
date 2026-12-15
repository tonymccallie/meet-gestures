import type { EffectId } from "../types.ts";
import type { Effect } from "./core.ts";
import { Censor, Glitch, TechnicalDifficulties, ZoomPunch } from "./frame.ts";
import { Disco, Lasers, RainCloud, Sparkles, Spotlight, Tears, ThisIsFine, ThoughtBubble, VignettePulse } from "./overlays.ts";
import { CodeRain, MathEquations } from "./text.ts";
import { Balloons, Bubbles, Confetti, EmojiBurst, EmojiRain, Fireworks, Hearts, Snow } from "./particles.ts";

export { EffectsLayer, type Ctx, type Effect } from "./core.ts";

const FACTORIES: Record<EffectId, (emoji: string) => Effect> = {
  balloons: () => new Balloons(),
  confetti: () => new Confetti(),
  fireworks: () => new Fireworks(),
  hearts: () => new Hearts(),
  rainCloud: () => new RainCloud(),
  lasers: () => new Lasers(),
  spotlight: () => new Spotlight(),
  sparkles: () => new Sparkles(),
  codeRain: () => new CodeRain(),
  mathEquations: () => new MathEquations(),
  disco: () => new Disco(),
  tears: () => new Tears(),
  censor: () => new Censor(),
  technicalDifficulties: () => new TechnicalDifficulties(),
  snow: () => new Snow(),
  bubbles: () => new Bubbles(),
  glitch: () => new Glitch(),
  zoomPunch: () => new ZoomPunch(),
  thoughtBubble: () => new ThoughtBubble(),
  thisIsFine: () => new ThisIsFine(),
  vignettePulse: () => new VignettePulse(),
  burst: (emoji) => new EmojiBurst(emoji),
  emojiRain: (emoji) => new EmojiRain(emoji),
};

export function isEffect(id: string): id is EffectId {
  return id in FACTORIES;
}

export function createEffect(id: EffectId, emoji: string): Effect {
  return FACTORIES[id](emoji);
}
