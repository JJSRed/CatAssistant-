// Speech to text with Whisper, run on this PC. The model downloads once from Hugging Face and is cached;
// the user's audio never leaves the PC.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

env.allowLocalModels = false;
// Engine files come from our own server (copied by automation/copy-ort.mjs), never from a CDN.
env.backends.onnx.wasm!.wasmPaths = {
  mjs: "/ort/ort-wasm-simd-threaded.asyncify.mjs",
  wasm: "/ort/ort-wasm-simd-threaded.asyncify.wasm",
};

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

self.onmessage = async (e: MessageEvent<Float32Array>) => {
  try {
    asr ??= pipeline("automatic-speech-recognition", "onnx-community/whisper-base", {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p: { status: string }) => { if (p.status === "progress") self.postMessage({ loading: true }); },
    }) as Promise<AutomaticSpeechRecognitionPipeline>;
    const out = await (await asr)(e.data, { language: "english", task: "transcribe" });
    self.postMessage({ text: (Array.isArray(out) ? out[0] : out).text.trim() });
  } catch (err) {
    asr = null; // try a fresh load next time
    self.postMessage({ error: String(err) });
  }
};
