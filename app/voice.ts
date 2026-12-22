"use client";
import { useEffect, useRef, useState } from "react";

// Swell's voice: a built-in Windows voice, pitched up and quickened so it sounds cheerful. Offline, nothing to install.
export function speak(text: string) {
  const s = window.speechSynthesis;
  if (!s) return;
  s.cancel();
  const clean = text.replace(/[\p{Extended_Pictographic}\uFE0F*_#`>~]/gu, "").trim(); // emoji and markdown read badly
  if (!clean) return;
  const u = new SpeechSynthesisUtterance(clean);
  const en = s.getVoices().filter((v) => v.lang.startsWith("en"));
  u.voice = en.find((v) => /natural/i.test(v.name)) ?? en.find((v) => /aria|jenny|zira/i.test(v.name)) ?? en[0] ?? null;
  u.pitch = 1.3;
  u.rate = 1.1;
  s.speak(u);
}

export const hush = () => window.speechSynthesis?.cancel();

// One Whisper worker for the whole app, so the model loads once even when the chat tab is reopened.
let worker: Worker | null = null;

export type Ears = "idle" | "listening" | "working" | "loading";

// Push to talk: start() records, stop() turns the recording into text and hands it to onText.
export function useMic(onText: (text: string) => void) {
  const [state, setState] = useState<Ears>("idle");
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const cb = useRef(onText);
  useEffect(() => { cb.current = onText; });
  useEffect(() => () => { if (rec.current?.state === "recording") rec.current.stop(); }, []);

  async function start() {
    setError("");
    hush(); // don't record Swell talking
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError("I can't hear you. Check a microphone is plugged in and allowed.");
    }
    const r = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    let limit = 0;
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = async () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      setState("working");
      try {
        // Whisper wants 16 kHz mono; decoding into a 16 kHz context resamples for us.
        const ctx = new AudioContext({ sampleRate: 16000 });
        const pcm = (await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer())).getChannelData(0);
        ctx.close();
        worker ??= new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
        const w = worker;
        const text = await new Promise<string>((ok, fail) => {
          w.onmessage = (e) => (e.data.loading ? setState("loading") : e.data.error ? fail(new Error(e.data.error)) : ok(e.data.text));
          w.postMessage(pcm, [pcm.buffer]);
        });
        if (text) cb.current(text);
        else setError("I didn't catch that. Try again?");
      } catch (err) {
        console.error("Speech to text failed:", err);
        setError("My ears aren't working right now. Try typing instead.");
      } finally {
        setState("idle");
      }
    };
    rec.current = r;
    r.start();
    setState("listening");
    limit = window.setTimeout(() => r.state === "recording" && r.stop(), 30000); // Whisper hears 30 s at a time
  }

  const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); };
  return { state, error, start, stop };
}
