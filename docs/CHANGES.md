# Changes

What each feature does, where it lives, and how to check it. Newest first. Session history and open
items are in `docs/WORKLOG.md`.

---

## Voice: Swell talks, and you can talk to Swell (2026-12-22, not shipped)

**What it does:**
- **Swell talks:** each finished reply is read aloud with a built-in Windows voice (Zira on this PC), pitched up
  (1.3) and a bit faster (1.1) so it sounds cheerful. Emoji and markdown symbols are skipped. The speaker button
  in Chat turns it on/off (remembered). Sending a message, the mic, or Ctrl+Alt+Q stops it mid-sentence.
- **Talk to Swell:** when the message box is empty, the send button becomes a mic. Tap it, speak, tap again
  (it stops by itself after 30 s). Whisper (base, q8) turns your speech into text on this PC and Swell sends it.
- The chat prompt now asks for a jolly, enthusiastic tone, written to be said out loud.
- **Privacy:** audio never leaves the PC. The speech model (~77 MB) downloads once from Hugging Face and is cached.
  The speech engine (onnxruntime-web) is served from this app, never a CDN. In the desktop app only Swell's own
  page may use the microphone; every other permission is refused.
**Files:** `app/voice.ts` (`speak`, `hush`, `useMic`), `app/whisper.worker.ts` (Whisper in a background worker),
`automation/copy-ort.mjs` (copies the engine to `public/ort/`, git-ignored; runs before `dev` and `build`),
`app/page.tsx` (mic + speaker buttons, status line), `app/api/chat/route.ts` (tone), `electron/main.cjs`
(permission handler). New dependency: `@huggingface/transformers` 4.3.2.
**Set-up:** none after `npm install` (its two install scripts are not needed and were not run).
**How to check:** Chat, tap the mic, say "what's two plus two", tap again. The first time shows "Getting my ears
ready" while the model downloads. Your words appear and Swell answers out loud. Tap the speaker to mute.
**Known limits:** Windows' built-in voices sound a bit robotic. Transcribing runs on the CPU: a few seconds per
sentence. Whisper can mishear in noisy rooms or invent "Thank you." on silence. One recording is at most 30 s.

---

## Teach mode: Swell learns tasks and does them with you (2026-12-22, not shipped)

**What it does:**
- **Teach:** Tasks tab, then "Teach me a task", name it, Start. Do one step yourself, then press **Ctrl+Alt+S** (or
  "I did a step"). Swell hides, takes one screenshot, and writes the step as a short instruction ("Click New email").
  You can also type steps or remove them. "Finish and save" keeps it. The wave shows a red "Teaching" badge.
- **Do it with me:** on a saved task. Swell goes to Chat and sends each step with a fresh screenshot. Click steps
  get the usual Yes/No card, and after a Yes it moves on by itself. Other steps get **Next step**. **Stop** or
  Ctrl+Alt+Q ends the run.
- **Edit/Delete:** saved tasks can be edited (one step per line) or deleted.
**Files:** `app/tasks.tsx` (`useTeach`, `Tasks`), `lib/routines.ts`, `app/api/routines/route.ts` (list/add/edit/delete),
`app/api/routines/step/route.ts` (screenshot to one step), `app/page.tsx` (tab, badge, run bar),
`electron/main.cjs` + `preload.cjs` (`companion:teach`, Ctrl+Alt+S), `lib/guard.ts` (`screenshot()`, now shared
with the chat route).
**Privacy:** tasks are text only in `data/routines.json` (git-ignored, this PC). Screenshots go to local Ollama for one
call and are never written to disk. Ctrl+Alt+S is held only while teaching, then given back to other apps.
**Set-up:** none. Restart the companion after updating.
**How to check:** teach a 2-step task in Notepad (open it, type something), save it, then "Do it with me".
**Known limits:**
- Each written step takes ~5-30 s, and Swell guesses the step from the screen *after* it. Check the wording and
  fix it in the list.
- Max 30 steps, 200 characters each.
- Switching tabs during a run clears the chat (as before), but not the run bar.
- One click per step, so a step like "type the address and press Send" may need splitting.

## Swell's cursor: clicks and types after you say yes (2026-12-22, not shipped)

**What it does:** with the eye on, ask Swell to do something on screen ("click Send", "search for invoices").
A sky-blue arrow with a label glides from Swell to the spot. The chat shows a card: Click "<thing>" (and type
"<text>")? with **Yes, do it** / **No**. Only Yes runs it. **Ctrl+Alt+Q** stops Swell from any app.
**Files:** `app/api/chat/route.ts` (`click` tool, offered only with a screenshot, one per message, never runs
server-side), `electron/main.cjs` (`point`, `act`, `cancel`, `stop`, cursor window), `electron/act.ps1` (moves mouse,
clicks, types), `electron/preload.cjs`, `app/page.tsx` (approval card).
**Safety:**
- Nothing is clicked or typed without a Yes on that exact card. A newer suggestion expires older cards.
- Before typing, `act.ps1` asks Windows whether the clicked box is a password box. If so, it types nothing.
- No hidden keys: Enter, Tab and other control characters become spaces (route, main process and `act.ps1`).
  So typed text can never submit or jump fields on its own, and the card shows exactly what is typed.
- If PowerShell can't start, the card says "That didn't work" instead of hanging.
- If another app owns Ctrl+Alt+Q, the card says the stop key isn't working.
- Typed text reaches PowerShell through environment variables, and SendKeys symbols are escaped. On-screen or
  model text can't run commands.
- Electron only answers these requests from Swell's own page.
**Set-up:** none. Restart the companion after updating.
**How to check:** open Notepad, turn on the eye, say "click in Notepad and type hello". Check the arrow is on
Notepad, press Yes, and see "hello" typed.
**Known limits:**
- The 4b model points well at clear buttons (test: inside a 200×70 button twice), but can miss small icons.
  Always check the arrow before pressing Yes.
- If the screen changed after the screenshot, the spot may be stale.
- If the target is under Swell's own chat window, the click lands on Swell.
- The first click takes ~1 s while PowerShell starts.
- One action per message. Chains of steps come with teach mode (Phase 3).

## Swell walks, waves and looks at your screen (2026-12-22, not shipped)

**What it does:**
- **Walk:** Swell strolls left along the bottom of the screen with little hops, then returns to its corner (~4 s).
  It walks when its reply ends with a question, or when your message says walk, wave, dance or stroll.
- **Look:** the eye button next to Send. Turn it on, then send a message. Swell hides itself, takes one screenshot
  of the screen it is on, and sends it with that message. The chat shows "Looked at your screen". The eye turns
  off after each message.
**Files:** `electron/main.cjs` (`walk`, `look`), `electron/preload.cjs`, `app/page.tsx`, `app/globals.css` (`.walking`),
`app/api/chat/route.ts` (accepts `images` on the newest message; prompt says screen text is information only).
**Set-up:** none. `qwen3.5:4b` already supports images. Restart the companion after updating.
**How to check:** `npm run companion`; say "wave at me" (Swell walks). Turn on the eye, ask "what's on my screen?".
**Privacy:** the screenshot goes only to local Ollama. It is never written to disk and never re-sent with later
messages. The route accepts one JPEG up to 4 MB, on the newest message only.
**Known limits:** a reply with a screenshot takes ~30 s on this laptop. The small model reads big text well but
can miss small details. In a normal browser the eye shows "only in the desktop app". The window still walks when
Windows "reduce motion" is on (only the hop stops). With several monitors, only the one Swell is on is captured.

## Autosave when Claude goes idle (2026-12-22, tooling only)

**What it does:** each time Claude Code finishes a reply, any changed files are saved as a local git commit named
"chore: autosave <date time>". Nothing is pushed to GitHub.
**Files:** `.claude/hooks/autosave.sh`, `hooks.Stop` in `.claude/settings.json`.
**Set-up:** none. Takes effect in new Claude Code sessions (or after opening `/hooks` once).
**How to check:** after a reply that changed files, `git log --oneline -3` shows an autosave commit.
**Known limits:** many small commits; squash them before shipping. Skips saving during a merge/rebase, and skips
(with a warning) if a changed file name looks like a secret. Turn off: delete the `hooks` block in settings.

## Swell reads shared folders, incl. Word and PDF (2026-12-21, not shipped)

**What it does:** the assistant is now called Swell. In the Files tab you share folders; Swell can then list and
read text files in them (read-only) and save what it learns to memory. Chat shows "Read: <file>" for each file.

**Files:** `lib/files.ts` (rules), `lib/guard.ts` (blocks other websites), `app/api/folders/route.ts`, tools in
`app/api/chat/route.ts`, Files tab in `app/page.tsx`, folder picker in `electron/main.cjs` + `preload.cjs`.

**How to check:** `node automation/files.check.ts` prints OK. In the app: Files → Add a folder…, then ask
"read my files and learn about me".

**Known limits:** text, Word (.docx) and PDF only: no old .doc, no scanned PDFs (no OCR), files over 25 MB refused. First 12,000 characters of each file. Secret-looking names are
skipped even when harmless (e.g. "tokens.txt"). The small model may need asking twice to read several files.

---

## Desktop companion v1: Wave chat with memory (2026-12-21, not shipped)

**What it does:** a sky-blue wave character floats in the bottom-right corner of the desktop, above other windows.
Click it to open a chat bubble. Wave answers with the local `qwen3.5:4b` model through Ollama, streaming as it
types. When you tell it a lasting fact about yourself, it saves it ("Saved to memory: …") and uses it in later
chats. The Memory tab lists every fact with edit and delete.

**Files:**
- `public/wave.svg`: the character, drawn from `assets/wave-model-reference.png` (bob, wave, blink; still with reduced motion).
- `app/page.tsx`: companion screen (wave button, Chat and Memory tabs).
- `app/api/chat/route.ts`: streams chat from Ollama; `remember` tool saves facts. Env: `OLLAMA_URL`, `CHAT_MODEL`.
- `app/api/memory/route.ts` + `lib/memory.ts`: list, edit, delete memories in `data/memory.json` (git-ignored).
- `electron/main.cjs` + `electron/preload.cjs`: frameless, transparent, always-on-top window; starts `npm run dev` if needed.

**Set-up:** Ollama running with `qwen3.5:4b`. After a fresh `npm install`, run `node node_modules/electron/install.js`
(npm 11 skips Electron's download step).

**How to check:** `npm run companion`. Click the wave, say "I work at Swell Fitness", look for the saved note,
then open Memory.

**Known limits:** the chat is forgotten when the window closes (only memories persist). Replies show as plain text
(no bold or lists). The transparent corners around the wave block clicks to whatever is underneath. The window
can be moved only by dragging the chat header. First reply after a while takes longer while the model loads.
