"use client";

import { useEffect, useRef, useState } from "react";
import { Tasks, useTeach, type Routine } from "./tasks";
import { hush, speak, useMic, type Ears } from "./voice";

declare global {
  interface Window { // set by electron/preload.cjs
    companion?: {
      setOpen: (open: boolean) => void; pickFolder: () => Promise<string | null>; walk: () => void; look: () => Promise<string | null>;
      point: (a: Action) => Promise<boolean>; act: () => Promise<ActResult>; cancel: () => void; onStopped: (cb: () => void) => () => void;
      stopKeyWorks: () => Promise<boolean>; teach: (on: boolean) => Promise<boolean>; onTeachStep: (cb: () => void) => () => void;
    };
  }
}

type Action = { x: number; y: number; what: string; text: string };
type ActResult = "done" | "password" | "stopped" | "failed" | "none";
type ActState = "ask" | "doing" | "no" | ActResult;
const ACT_TEXT: Record<Exclude<ActState, "ask">, string> = {
  doing: "Doing it…", done: "Done.", no: "Okay, I won't.", stopped: "Stopped.", none: "That expired. Ask me again.",
  password: "That's a password box, so I clicked but didn't type anything.", failed: "That didn't work. Want to try again?",
};
// "action" items: text = what Swell wants to click, typed = text to type after, state = the user's answer.
type Item = { kind: "user" | "assistant" | "saved" | "read" | "look" | "action" | "error"; text: string; typed?: string; state?: ActState };
const WALK_WORDS = /\b(walk|wave|dance|stroll)\b/i;
type Tab = "chat" | "memory" | "files" | "tasks";
const TABS: [Tab, string][] = [["chat", "Chat"], ["tasks", "Tasks"], ["memory", "Memory"], ["files", "Files"]];
type Run = { routine: Routine; key: number };
type Memory = { id: string; text: string; savedAt: string };

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const SendIcon = () => <svg viewBox="0 0 24 24" className="size-5" aria-hidden><path {...stroke} d="M5 12h13M13 6l6 6-6 6" /></svg>;
const CloseIcon = () => <svg viewBox="0 0 24 24" className="size-5" aria-hidden><path {...stroke} d="M6 6l12 12M18 6L6 18" /></svg>;
const TrashIcon = () => <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path {...stroke} d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>;
const PenIcon = () => <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path {...stroke} d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" /></svg>;
const FileIcon = () => <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden><path {...stroke} d="M6 3h8l4 4v14H6zM14 3v4h4" /></svg>;
const FolderIcon = () => <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden><path {...stroke} d="M3 6h6l2 2h10v11H3z" /></svg>;
const CursorIcon = () => <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden><path {...stroke} d="M4 3l16 8-7 2-3 7z" /></svg>;
const EyeIcon = () => <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden><path {...stroke} d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle {...stroke} cx="12" cy="12" r="3" /></svg>;
const MicIcon = () => <svg viewBox="0 0 24 24" className="size-5" aria-hidden><rect {...stroke} x="9" y="3" width="6" height="11" rx="3" /><path {...stroke} d="M5 11a7 7 0 0014 0M12 18v3" /></svg>;
const SpeakerIcon = ({ on }: { on: boolean }) => <svg viewBox="0 0 24 24" className="size-5" aria-hidden><path {...stroke} d="M4 9h4l5-4v14l-5-4H4z" /><path {...stroke} d={on ? "M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" : "M17 9l5 6M22 9l-5 6"} /></svg>;
const EARS_TEXT: Record<Exclude<Ears, "idle">, string> = {
  listening: "Listening… tap the mic again when you're done.", working: "Working out what you said…",
  loading: "Getting my ears ready. The first time downloads about 80 MB.",
};
const SparkIcon =() => <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden><path {...stroke} d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18" /></svg>;

export default function Companion() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const [busy, setBusy] = useState(false);
  const [walking, setWalking] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const teach = useTeach();

  function toggle(next: boolean) {
    setOpen(next);
    window.companion?.setOpen(next);
  }

  // The desktop app moves the window; the hop shows in a browser too. Matches the 4 s walk in electron/main.cjs.
  function walk() {
    window.companion?.walk();
    setWalking(true);
    setTimeout(() => setWalking(false), 4000);
  }

  return (
    <main className="flex h-full flex-col items-end justify-end gap-2 p-2">
      {open && (
        <section aria-label="Swell assistant" className="bubble-in relative flex min-h-0 w-full flex-1 flex-col rounded-3xl border-2 border-sky bg-foam shadow-[0_12px_32px_-8px_rgba(27,58,92,0.35)]">
          <header className="drag flex items-center gap-1 border-b-2 border-mist px-4 py-2">
            <h1 className="mr-auto text-lg font-extrabold">Swell</h1>
            {TABS.map(([t, label]) => (
              <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
                className={`no-drag rounded-full px-3 py-1 text-sm font-bold ${tab === t ? "bg-sea text-white" : "text-sea-ink hover:bg-mist"}`}>
                {label}
              </button>
            ))}
            <button onClick={() => toggle(false)} aria-label="Close chat" className="no-drag ml-1 rounded-full p-1.5 text-sea-ink hover:bg-mist">
              <CloseIcon />
            </button>
          </header>
          {tab === "chat" ? <Chat busy={busy} setBusy={setBusy} walk={walk} run={run} endRun={() => setRun(null)} />
            : tab === "tasks" ? <Tasks teach={teach} onRun={(routine) => { setRun({ routine, key: Date.now() }); setTab("chat"); }} />
            : tab === "memory" ? <MemoryList /> : <Folders />}
          <span aria-hidden className="absolute -bottom-[9px] right-16 size-4 rotate-45 border-b-2 border-r-2 border-sky bg-foam" />
        </section>
      )}
      <button onClick={() => toggle(!open)} aria-label={open ? "Hide Swell's chat" : "Talk to Swell"} aria-expanded={open}
        className="no-drag relative shrink-0 rounded-full">
        {teach.draft && <span className="absolute left-1 top-2 rounded-full bg-coral px-2 py-0.5 text-xs font-bold text-white">Teaching</span>}
        {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG must stay an <img> so its CSS runs */}
        <img src="/wave.svg" alt="" width={150} height={150} draggable={false} className={walking ? "walking" : busy ? "thinking" : ""} />
      </button>
    </main>
  );
}

function Chat({ busy, setBusy, walk, run, endRun }: {
  busy: boolean; setBusy: (b: boolean) => void; walk: () => void; run: Run | null; endRun: () => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState("");
  const [look, setLook] = useState(false);
  const [stopKey, setStopKey] = useState(true);
  const [slow, setSlow] = useState(false);
  const [at, setAt] = useState(0); // step of the task being run
  // Chat only mounts after a click, so reading localStorage here can't upset server rendering.
  const [talk, setTalk] = useState(() => localStorage.getItem("swell-quiet") !== "1");
  const mic = useMic((text) => (busy ? setDraft(text) : send(text)));
  const end = useRef<HTMLDivElement>(null);
  const endRunRef = useRef(endRun);
  useEffect(() => { endRunRef.current = endRun; });

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [items, busy]);

  const setState = (match: (s?: ActState) => boolean, state: ActState) =>
    setItems((xs) => xs.map((it) => (it.kind === "action" && match(it.state) ? { ...it, state } : it)));

  // Stop key (Ctrl+Alt+Q) from any app; leaving the chat also drops an unanswered action.
  useEffect(() => {
    const off = window.companion?.onStopped?.(() => { setState((s) => s === "ask" || s === "doing", "stopped"); endRunRef.current(); hush(); });
    window.companion?.stopKeyWorks?.().then(setStopKey); // false if another app owns Ctrl+Alt+Q
    return () => { off?.(); window.companion?.cancel(); };
  }, []);

  async function answer(yes: boolean) {
    if (!yes) { window.companion?.cancel(); return setState((s) => s === "ask", "no"); }
    setState((s) => s === "ask", "doing");
    const r = (await window.companion?.act()) ?? "none";
    setState((s) => s === "doing", r);
    if (r === "done" && run) next(); // running a task: go on to the next step after each approved one
  }

  // Running a saved task: one step per message, each with a fresh look at the screen.
  async function runStep(i: number) {
    if (!run) return;
    const { name, steps } = run.routine;
    setAt(i);
    await send(`Task "${name}", step ${i + 1} of ${steps.length}: ${steps[i]}\nDo this step now on my screen.`, true);
  }
  function next() {
    if (!run) return;
    if (at + 1 < run.routine.steps.length) return runStep(at + 1);
    setItems((xs) => [...xs, { kind: "assistant", text: `All done with "${run.routine.name}"! 🌊` }]);
    endRun();
  }
  function stopRun() {
    window.companion?.cancel();
    setState((s) => s === "ask", "stopped");
    endRun();
  }
  // Start once per run. The timer's cleanup also stops React's dev double-run from sending step 1 twice.
  useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => runStep(0));
    return () => clearTimeout(t);
  }, [run?.key]); // eslint-disable-line react-hooks/exhaustive-deps -- runStep is recreated each render

  async function send(text = draft.trim(), withShot = look) {
    if (!text || busy) return;
    const history = [...items.filter((i) => i.kind === "user" || i.kind === "assistant"), { kind: "user" as const, text }];
    setItems((xs) => [...xs, { kind: "user", text }]);
    if (text === draft.trim()) setDraft("");
    setBusy(true);
    hush();
    if (WALK_WORDS.test(text)) walk();
    const timer = setTimeout(() => setSlow(true), 8000);
    let reply = "", acted = false;

    // Text chunks grow the reply in progress; a "saved" or error note ends it.
    const append = (kind: Item["kind"], v: string) => setItems((xs) => {
      const last = xs.at(-1);
      if (kind === "assistant" && last?.kind === "assistant") return [...xs.slice(0, -1), { kind, text: last.text + v }];
      return [...xs, { kind, text: v }];
    });

    try {
      const messages: { role: string; content: string; images?: string[] }[] = history.map((i) => ({ role: i.kind, content: i.text }));
      if (withShot) {
        setLook(false);
        const shot = await window.companion?.look();
        if (!shot) throw new Error("look");
        messages[messages.length - 1].images = [shot];
        append("look", "");
      }
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });
      if (!res.ok || !res.body) throw new Error();
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split("\n");
        buf = lines.pop()!;
        for (const line of lines.filter(Boolean)) {
          const e = JSON.parse(line) as { t: string; v: string };
          if (e.t === "text") reply += e.v;
          if (e.t === "action") {
            const a = JSON.parse(e.v) as Action;
            acted = true;
            // A new action replaces any unanswered one, so an old "Yes" can't trigger it.
            if (await window.companion?.point(a)) setItems((xs) => [
              ...xs.map((it) => (it.state === "ask" ? { ...it, state: "none" as const } : it)),
              { kind: "action", text: a.what, typed: a.text, state: "ask" },
            ]);
            else append("error", "I can only click in the desktop app, right after looking at your screen.");
            continue;
          }
          append(e.t === "text" ? "assistant" : e.t === "saved" || e.t === "read" ? e.t : "error", e.v);
        }
      }
      if (talk) speak(reply);
      if (reply.trim().endsWith("?") && !acted) walk(); // strolls over when it asks you something (not mid-approval)
    } catch (err) {
      append("error", err instanceof Error && err.message === "look"
        ? "I can only see your screen in the desktop app (npm run companion)."
        : "I couldn't reach the app's server. Is it still running?");
    } finally {
      clearTimeout(timer);
      setSlow(false);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {items.length === 0 && (
          <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[15px] leading-relaxed">
            Hey! I&apos;m Swell. Ask me anything, get me to write something, or tell me about yourself and I&apos;ll remember it. Tap the eye and I&apos;ll look at your screen too.
          </p>
        )}
        {items.map((it, i) =>
          it.kind === "user" ? (
            <p key={i} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-sea px-3.5 py-2.5 text-[15px] leading-relaxed text-white">{it.text}</p>
          ) : it.kind === "assistant" ? (
            <p key={i} className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-[15px] leading-relaxed">{it.text}</p>
          ) : it.kind === "saved" ? (
            <p key={i} className="flex items-center gap-1.5 text-sm font-semibold text-sea-ink"><SparkIcon />Saved to memory: {it.text}</p>
          ) : it.kind === "action" ? (
            <div key={i} className="max-w-[90%] rounded-2xl border-2 border-sky bg-white px-3.5 py-3 text-[15px] leading-relaxed">
              <p className="flex items-start gap-1.5 font-bold"><CursorIcon />
                <span>Click &ldquo;{it.text}&rdquo;{it.typed && <> and type &ldquo;{it.typed}&rdquo;</>}?</span>
              </p>
              {it.state === "ask" ? (
                <>
                  <div className="mt-2 flex gap-2">
                    <button onClick={() => answer(true)} className="rounded-full bg-sea px-4 py-1.5 font-bold text-white hover:bg-sea-ink">Yes, do it</button>
                    <button onClick={() => answer(false)} className="rounded-full border-2 border-mist px-4 py-1.5 font-bold text-sea-ink hover:bg-mist">No</button>
                  </div>
                  <p className="mt-2 text-sm text-sea-ink">
                    My cursor shows the spot. {stopKey ? "Ctrl+Alt+Q stops me any time." : "My stop key isn't working (another app uses Ctrl+Alt+Q), so only press Yes if you're sure."}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm font-semibold text-sea-ink" role="status">{ACT_TEXT[it.state ?? "none"]}</p>
              )}
            </div>
          ) : it.kind === "look" ? (
            <p key={i} className="flex items-center gap-1.5 text-sm font-semibold text-sea-ink"><EyeIcon />Looked at your screen</p>
          ) : it.kind === "read" ? (
            <p key={i} className="flex items-center gap-1.5 break-all text-sm font-semibold text-sea-ink"><FileIcon />Read: {it.text}</p>
          ) : (
            <p key={i} role="alert" className="rounded-xl border-2 border-coral/40 bg-white px-3 py-2 text-sm text-coral">{it.text}</p>
          ),
        )}
        {busy && items.at(-1)?.kind !== "assistant" && (
          <p className="text-sm text-sea-ink">
            <span className="sr-only">Swell is thinking</span>
            <span aria-hidden className="text-xl font-black tracking-widest"><span className="dot">.</span><span className="dot">.</span><span className="dot">.</span></span>
            {slow && <span className="block">Waking up. The first reply takes a little longer.</span>}
          </p>
        )}
        <div ref={end} />
      </div>
      {run && (
        <div className="flex items-center gap-2 border-t-2 border-mist bg-mist/60 px-3 py-2 text-sm font-semibold text-sea-ink">
          <span className="mr-auto min-w-0 truncate" role="status">Step {at + 1} of {run.routine.steps.length} · {run.routine.name}</span>
          <button onClick={next} disabled={busy || items.some((it) => it.state === "ask" || it.state === "doing")}
            className="shrink-0 whitespace-nowrap rounded-full bg-sea px-3 py-1 font-bold text-white hover:bg-sea-ink disabled:bg-mist disabled:text-sea-ink">
            {at + 1 < run.routine.steps.length ? "Next step" : "Finish"}
          </button>
          <button onClick={stopRun} className="shrink-0 rounded-full px-3 py-1 font-bold text-coral hover:bg-white">Stop</button>
        </div>
      )}
      {(mic.state !== "idle" || mic.error) && (
        <p role={mic.error ? "alert" : "status"} className={`border-t-2 border-mist px-4 pt-2 text-sm font-semibold ${mic.error ? "text-coral" : "text-sea-ink"}`}>
          {mic.state === "idle" ? mic.error : EARS_TEXT[mic.state]}
        </p>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t-2 border-mist p-3">
        <label htmlFor="msg" className="sr-only">Message Swell</label>
        <textarea id="msg" rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Message Swell…"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border-2 border-mist bg-white px-3 py-2 text-base placeholder:text-sea-ink/70 focus:border-sky" />
        <button type="button" onClick={() => setLook(!look)} aria-pressed={look}
          aria-label="Show Swell my screen with this message" title="Show Swell my screen with this message"
          className={`grid size-11 place-items-center rounded-full border-2 ${look ? "border-sea bg-sea text-white" : "border-mist text-sea-ink hover:bg-mist"}`}>
          <EyeIcon />
        </button>
        <button type="button" onClick={() => { const on = !talk; setTalk(on); localStorage.setItem("swell-quiet", on ? "0" : "1"); if (!on) hush(); }}
          aria-pressed={talk} aria-label="Swell reads replies aloud" title="Swell reads replies aloud"
          className={`grid size-11 place-items-center rounded-full border-2 ${talk ? "border-sea bg-sea text-white" : "border-mist text-sea-ink hover:bg-mist"}`}>
          <SpeakerIcon on={talk} />
        </button>
        {draft.trim() ? (
          <button type="submit" disabled={busy} aria-label="Send"
            className="grid size-11 place-items-center rounded-full bg-sea text-white hover:bg-sea-ink disabled:bg-mist disabled:text-sea-ink/60">
            <SendIcon />
          </button>
        ) : (
          <button type="button" onClick={mic.state === "listening" ? mic.stop : mic.start} disabled={mic.state === "working" || mic.state === "loading"}
            aria-pressed={mic.state === "listening"} aria-label={mic.state === "listening" ? "Stop and send what I said" : "Speak to Swell"}
            className={`grid size-11 place-items-center rounded-full text-white disabled:bg-mist disabled:text-sea-ink/60 ${mic.state === "listening" ? "bg-coral" : "bg-sea hover:bg-sea-ink"}`}>
            <MicIcon />
          </button>
        )}
      </form>
    </>
  );
}

function MemoryList() {
  const [list, setList] = useState<Memory[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const load = () => fetch("/api/memory").then((r) => r.json()).then(setList).catch(() => setError("Couldn't load memories."));
  useEffect(() => { load(); }, []);

  async function save(id: string) {
    const r = await fetch("/api/memory", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, text }) });
    if (!r.ok) return setError((await r.json()).error ?? "Couldn't save.");
    setEditing(null);
    setError("");
    load();
  }

  async function remove(m: Memory) {
    if (!confirm(`Forget "${m.text}"?`)) return;
    await fetch(`/api/memory?id=${encodeURIComponent(m.id)}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <p className="mb-3 text-sm text-sea-ink">Everything Swell remembers about you. It stays on this PC. Fix or delete anything.</p>
      {error && <p role="alert" className="mb-2 text-sm text-coral">{error}</p>}
      {list === null ? <p className="text-sm text-sea-ink">Loading…</p> : list.length === 0 ? (
        <p className="rounded-2xl bg-white px-3.5 py-3 text-[15px]">Nothing yet. Tell Swell something about yourself in the chat, like your job or what you&apos;re learning.</p>
      ) : (
        <ul className="space-y-2">
          {list.map((m) => (
            <li key={m.id} className="flex items-start gap-2 rounded-2xl bg-white px-3.5 py-2.5">
              {editing === m.id ? (
                <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); save(m.id); }}>
                  <label htmlFor={`m-${m.id}`} className="sr-only">Edit memory</label>
                  <input id={`m-${m.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} autoFocus
                    className="min-w-0 flex-1 rounded-lg border-2 border-mist px-2 py-1 text-base focus:border-sky" />
                  <button className="rounded-full bg-sea px-3 text-sm font-bold text-white hover:bg-sea-ink">Save</button>
                  <button type="button" onClick={() => setEditing(null)} className="rounded-full px-2 text-sm font-bold text-sea-ink hover:bg-mist">Cancel</button>
                </form>
              ) : (
                <>
                  <span className="flex-1 text-[15px] leading-relaxed">{m.text}</span>
                  <button onClick={() => { setEditing(m.id); setText(m.text); }} aria-label={`Edit: ${m.text}`} className="rounded-full p-1.5 text-sea-ink hover:bg-mist"><PenIcon /></button>
                  <button onClick={() => remove(m)} aria-label={`Forget: ${m.text}`} className="rounded-full p-1.5 text-coral hover:bg-mist"><TrashIcon /></button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Folders() {
  const [list, setList] = useState<string[] | null>(null);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const picker = typeof window !== "undefined" && !!window.companion?.pickFolder;

  const load = () => fetch("/api/folders").then((r) => r.json()).then(setList).catch(() => setError("Couldn't load folders."));
  useEffect(() => { load(); }, []);

  async function add(path: string | null | undefined) {
    if (!path) return;
    const r = await fetch("/api/folders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }) });
    const j = await r.json();
    setError(r.ok ? "" : j.error ?? "Couldn't add that folder.");
    if (r.ok) { setTyped(""); load(); }
  }

  async function remove(f: string) {
    await fetch(`/api/folders?path=${encodeURIComponent(f)}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <p className="mb-3 text-sm text-sea-ink">
        Folders Swell may read to learn about you. It reads text, Word (.docx) and PDF files, never changes or deletes anything,
        and always skips files that look private (passwords, keys, .env).
      </p>
      {error && <p role="alert" className="mb-2 text-sm text-coral">{error}</p>}
      {list === null ? <p className="text-sm text-sea-ink">Loading…</p> : list.length === 0 ? (
        <p className="mb-3 rounded-2xl bg-white px-3.5 py-3 text-[15px]">No folders shared yet. Add one, then ask Swell something like &ldquo;read my notes and learn about me&rdquo;.</p>
      ) : (
        <ul className="mb-3 space-y-2">
          {list.map((f) => (
            <li key={f} className="flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5">
              <FolderIcon />
              <span className="flex-1 break-all text-[15px]">{f}</span>
              <button onClick={() => remove(f)} aria-label={`Stop sharing ${f}`} className="rounded-full p-1.5 text-coral hover:bg-mist"><TrashIcon /></button>
            </li>
          ))}
        </ul>
      )}
      {picker ? (
        <button onClick={async () => add(await window.companion!.pickFolder())}
          className="rounded-full bg-sea px-4 py-2 text-sm font-bold text-white hover:bg-sea-ink">Add a folder…</button>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(typed); }}>
          <label htmlFor="folder" className="sr-only">Folder path</label>
          <input id="folder" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="D:\Notes"
            className="min-w-0 flex-1 rounded-lg border-2 border-mist bg-white px-2 py-1 text-base focus:border-sky" />
          <button className="rounded-full bg-sea px-3 text-sm font-bold text-white hover:bg-sea-ink">Add</button>
        </form>
      )}
    </div>
  );
}
