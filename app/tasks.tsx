"use client";

import { useEffect, useRef, useState } from "react";

// Teach mode and saved tasks ("routines"). Steps are text only; screenshots are used once and dropped.
export type Routine = { id: string; name: string; steps: string[]; savedAt: string };
export type Teach = ReturnType<typeof useTeach>;
const JSON_HEADERS = { "Content-Type": "application/json" };

// Lives in the Companion, so teaching carries on while the panel is closed or on another tab.
export function useTeach() {
  const [draft, setDraft] = useState<{ name: string; steps: string[] } | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");
  const [keyOk, setKeyOk] = useState(true);
  const draftRef = useRef(draft);
  const busy = useRef(false);
  useEffect(() => { draftRef.current = draft; });

  // "I did a step": one screenshot (Swell hidden) -> one written step. The image goes nowhere else.
  async function capture() {
    const t = draftRef.current;
    if (!t || busy.current) return;
    busy.current = true;
    setCapturing(true);
    setError("");
    try {
      const image = await window.companion?.look();
      if (!image) throw new Error("I can only look at your screen in the desktop app. Type the step instead.");
      const r = await fetch("/api/routines/step", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ name: t.name, steps: t.steps, image }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Couldn't write that step down.");
      setDraft((cur) => cur && { ...cur, steps: [...cur.steps, j.step] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setCapturing(false);
    }
  }

  const captureRef = useRef(capture);
  useEffect(() => { captureRef.current = capture; });
  useEffect(() => window.companion?.onTeachStep?.(() => captureRef.current()), []); // Ctrl+Alt+S

  return {
    draft, capturing, error, keyOk, capture,
    start(name: string) {
      setDraft({ name, steps: [] });
      setError("");
      window.companion?.teach?.(true).then(setKeyOk);
    },
    edit(steps: string[]) { setDraft((cur) => cur && { ...cur, steps }); },
    end() {
      window.companion?.teach?.(false); // gives Ctrl+Alt+S back to other apps
      setDraft(null);
      setError("");
    },
  };
}

export function Tasks({ teach, onRun }: { teach: Teach; onRun: (r: Routine) => void }) {
  const [list, setList] = useState<Routine[] | null>(null);
  const [name, setName] = useState("");
  const [typed, setTyped] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [error, setError] = useState("");

  const load = () => fetch("/api/routines").then((r) => r.json()).then(setList).catch(() => setError("Couldn't load tasks."));
  useEffect(() => { load(); }, []);

  async function saveDraft() {
    const d = teach.draft!;
    const r = await fetch("/api/routines", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(d) });
    if (!r.ok) return setError((await r.json().catch(() => ({}))).error ?? "Couldn't save.");
    teach.end();
    setError("");
    load();
  }

  async function saveEdit(r: Routine) {
    const steps = editText.split("\n").map((s) => s.trim()).filter(Boolean);
    const res = await fetch("/api/routines", { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ id: r.id, name: r.name, steps }) });
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "Couldn't save.");
    setEditing(null);
    setError("");
    load();
  }

  async function remove(r: Routine) {
    if (!confirm(`Delete the task "${r.name}"?`)) return;
    await fetch(`/api/routines?id=${encodeURIComponent(r.id)}`, { method: "DELETE" });
    load();
  }

  const d = teach.draft;
  const btn = "rounded-full px-3 py-1 text-sm font-bold";
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      {(error || teach.error) && <p role="alert" className="mb-2 text-sm text-coral">{error || teach.error}</p>}
      {d ? (
        <section aria-label={`Teaching ${d.name}`} className="rounded-2xl border-2 border-sky bg-white px-3.5 py-3">
          <h2 className="font-extrabold">Teaching: {d.name}</h2>
          <p className="mt-1 text-sm text-sea-ink">
            Do one step of the task, then {teach.keyOk ? "press Ctrl+Alt+S (or the button)" : "press the button (Ctrl+Alt+S is taken by another app)"}.
            I&apos;ll look and write it down. Screenshots are deleted straight away.
          </p>
          {d.steps.length > 0 && (
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
              {d.steps.map((s, i) => (
                <li key={i}>
                  <span className="flex items-start gap-2">
                    <span className="flex-1">{s}</span>
                    <button onClick={() => teach.edit(d.steps.filter((_, j) => j !== i))} aria-label={`Remove step ${i + 1}`}
                      className="rounded-full px-2 text-sm font-bold text-coral hover:bg-mist">✕</button>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <button onClick={teach.capture} disabled={teach.capturing} className={`mt-3 ${btn} bg-sea text-white hover:bg-sea-ink disabled:bg-mist disabled:text-sea-ink`}>
            {teach.capturing ? "Looking…" : "I did a step"}
          </button>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { teach.edit([...d.steps, typed.trim()]); setTyped(""); } }}>
            <label htmlFor="step" className="sr-only">Type a step</label>
            <input id="step" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={200} placeholder="Or type a step…"
              className="min-w-0 flex-1 rounded-lg border-2 border-mist px-2 py-1 text-base focus:border-sky" />
            <button className={`${btn} border-2 border-mist text-sea-ink hover:bg-mist`}>Add</button>
          </form>
          <div className="mt-3 flex gap-2">
            <button onClick={saveDraft} disabled={!d.steps.length || teach.capturing} className={`${btn} bg-sea text-white hover:bg-sea-ink disabled:bg-mist disabled:text-sea-ink`}>Finish and save</button>
            <button onClick={teach.end} className={`${btn} text-sea-ink hover:bg-mist`}>Cancel</button>
          </div>
        </section>
      ) : (
        <form className="rounded-2xl bg-white px-3.5 py-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { teach.start(name.trim().slice(0, 80)); setName(""); } }}>
          <label htmlFor="task" className="font-extrabold">Teach me a task</label>
          <p className="mt-1 text-sm text-sea-ink">Show me once, step by step. Next time I can do it with you, asking before every click.</p>
          <div className="mt-2 flex gap-2">
            <input id="task" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Send the weekly report"
              className="min-w-0 flex-1 rounded-lg border-2 border-mist px-2 py-1 text-base focus:border-sky" />
            <button disabled={!name.trim()} className={`${btn} bg-sea text-white hover:bg-sea-ink disabled:bg-mist disabled:text-sea-ink`}>Start</button>
          </div>
        </form>
      )}

      <h2 className="mb-2 mt-4 text-sm font-extrabold text-sea-ink">Tasks I know</h2>
      {list === null ? <p className="text-sm text-sea-ink">Loading…</p> : list.length === 0 ? (
        <p className="rounded-2xl bg-white px-3.5 py-3 text-[15px]">None yet. Teach me one above.</p>
      ) : (
        <ul className="space-y-2">
          {list.map((r) => (
            <li key={r.id} className="rounded-2xl bg-white px-3.5 py-2.5">
              <p className="font-bold">{r.name}</p>
              {editing === r.id ? (
                <form onSubmit={(e) => { e.preventDefault(); saveEdit(r); }}>
                  <label htmlFor={`r-${r.id}`} className="text-sm text-sea-ink">One step per line</label>
                  <textarea id={`r-${r.id}`} value={editText} onChange={(e) => setEditText(e.target.value)} rows={Math.min(8, r.steps.length + 1)} autoFocus
                    className="mt-1 w-full rounded-lg border-2 border-mist px-2 py-1 text-base focus:border-sky" />
                  <div className="mt-1 flex gap-2">
                    <button className={`${btn} bg-sea text-white hover:bg-sea-ink`}>Save</button>
                    <button type="button" onClick={() => setEditing(null)} className={`${btn} text-sea-ink hover:bg-mist`}>Cancel</button>
                  </div>
                </form>
              ) : (
                <>
                  <ol className="mt-1 list-decimal pl-5 text-[15px] leading-relaxed">{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                  <div className="mt-2 flex gap-2">
                    <button onClick={() => onRun(r)} disabled={!!d} className={`${btn} bg-sea text-white hover:bg-sea-ink disabled:bg-mist disabled:text-sea-ink`}>Do it with me</button>
                    <button onClick={() => { setEditing(r.id); setEditText(r.steps.join("\n")); }} className={`${btn} text-sea-ink hover:bg-mist`}>Edit</button>
                    <button onClick={() => remove(r)} className={`${btn} text-coral hover:bg-mist`}>Delete</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
