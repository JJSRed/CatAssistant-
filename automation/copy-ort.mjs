// Copies the speech engine (onnxruntime-web) into public/ort so app/whisper.worker.ts loads it from this PC,
// not from a CDN. Runs before `npm run dev` and `npm run build`.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/ort", { recursive: true });
for (const f of ["ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"])
  copyFileSync(`node_modules/onnxruntime-web/dist/${f}`, `public/ort/${f}`);
