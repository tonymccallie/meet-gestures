// Bundles each entry point into dist/ and copies static files.
// esbuild rather than Vite: content scripts must be classic single-file scripts,
// and Vite can't emit several of those from one build.
import * as esbuild from "esbuild";
import { cp, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");

await rm("dist", { recursive: true, force: true });
await cp("static", "dist", { recursive: true });

const options = {
  entryPoints: ["src/main-world.ts", "src/isolated.ts", "src/recognizer.ts", "src/options.ts", "src/background.ts"],
  outdir: "dist",
  bundle: true,
  format: "iife",
  target: "chrome116",
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "info",
  // MG_DEBUG=1 logs what MediaPipe sees for each hand, for tuning gestures.
  define: { __MG_DEBUG__: JSON.stringify(!!process.env.MG_DEBUG) },
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
