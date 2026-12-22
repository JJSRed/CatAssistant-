# Work log

What was asked, what was decided, what was done and what is still open, newest session first.
**Every new session reads the "Open items" of the latest entry before starting work.**

Entry template:

```
## YYYY-MM-DD — <short title>
Status: in progress | awaiting user OK | shipped (<commit>)
### Instructions from the user
### Decisions
### Done
### Open items
```

---

## 2026-12-22 — Voice: Swell speaks and listens
Status: awaiting user OK
### Instructions from the user
- "give swell the ability to speak. Make it sound jolly and entusiastic and give me the ability to talk to swell."
### Decisions
- Speaking: the browser's speechSynthesis with Windows voices (offline, nothing to install), pitch 1.3 and rate 1.1.
- Listening: Whisper base (q8, ~77 MB) via transformers.js in a Web Worker, WASM. Chosen over Windows' old
  dictation (poor accuracy) and the browser's SpeechRecognition (needs Google's servers; doesn't work in Electron).
- Engine files are copied to `public/ort/` from node_modules (`automation/copy-ort.mjs`), so no remote code loads.
- Push to talk (tap mic, tap again), then send straight away. The mic replaces Send while the box is empty.
- Electron now refuses every permission except the microphone, for Swell's own page only.
### Done
- `app/voice.ts`, `app/whisper.worker.ts`, `automation/copy-ort.mjs`, `predev`/`prebuild` scripts, mic and speaker
  buttons in Chat, tone change in the chat prompt, Electron permission handler.
- Tested end to end in headless Chrome with a fake mic playing a made-up clip made with a Windows voice: heard
  "Hey swell, what is 2 plus 2?", Swell answered and spoke it with Zira at pitch 1.3. 21 s including the first model download.
  The clip was deleted afterwards. The user's real microphone was not used.
- tsc, eslint, files.check pass. Layout at 400×640: no overflow, 0 console errors.
### Open items
- User to try the mic and voice in the desktop app (first use downloads the model).
- Maybe later: a nicer voice (Piper or Kokoro, local neural voices), hands-free "Hey Swell" wake word.

---

## 2026-12-22 — Autosave on idle; plan for screen vision, cursor, teach mode, walking
Status: in progress
### Instructions from the user
- "Save progress everytime you idle."
- "Let the app be able to see my screen and learn the workflow. Add a cursor so that I can interact and see
  where it is clicking and navigating in the screen to assist me. It is very important that this app can learn
  as we do task together to build automation along the way. Add a feature to that lets the app walk or wave
  around the screen when it ask questions and when i ask it."
### Decisions
- Autosave = a Claude Code Stop hook (`.claude/hooks/autosave.sh`) that commits locally whenever Claude goes
  idle. It never pushes; pushing still needs the user's OK. It skips mid-merge/rebase and refuses secret-like files.
- `qwen3.5:4b` reports `vision` capability, so screen reading needs no new model. `gpt-oss:20b` has no vision.
- User chose: Swell asks before **every** click (cursor shows the target, user presses Yes). Stop key cancels;
  Swell never types passwords.
- User chose: teach mode keeps **text steps only**; screenshots are deleted straight after reading.
### Done
- Autosave hook added and tested: first autosave commit `712829f` holds all work since 7ffc1ad (not pushed).
- Preference saved to Claude's memory.
- Phase 1 built: walk/wave (Electron moves the window, CSS hop) and the eye button (one screenshot per message,
  never saved). Test with a made-up image: Swell read "Invoice total: 42 dollars" correctly in 29 s.
  tsc + lint clean; 400×640 screenshot: 0 console errors, no overflow.
- Security review fixes (automated security-guidance findings on earlier code):
  - `lib/files.ts`: network/device paths (`\\server\share`, `//x`, `\\?\`) refused before any disk access (stops
    Windows leaking the login hash to a remote server). Self-check covers it.
  - `lib/guard.ts`: API also requires Host `localhost:3001`/`127.0.0.1:3001` (blocks DNS rebinding). Fake Host → 403.
  - `electron/main.cjs`: exact-origin check for navigation and redirects; IPC (incl. screenshots) answers only
    Swell's own page.
- User: "Yes, start Phase 2". Built: `click` tool (screenshot-only, one per message), gliding labelled cursor,
  Yes/No card, `electron/act.ps1` (SetCursorPos + mouse_event + SendKeys, refuses password boxes), stop key
  Ctrl+Alt+Q. Pointing test on a made-up screen: both answers inside the target button. Dry run of act.ps1 with
  `$(whoami)`, `{}` `%` `+`: typed literally, nothing executed. Card screenshot: 0 errors. tsc + lint clean.
  Not yet tested: a real click on the user's screen (left for the user, Notepad test in CHANGES.md).
- `/ponytail-review` of today's work: 1 must-fix, 3 should-fix, 2 nice-to-have. User: "fix the hidden Enter typing,
  hanging card and stop key, make sure not to break anything or change anything inside the computer".
  Fixed: control characters → spaces in route, `point()` and `act.ps1` (no more `{ENTER}`); `act()` resolves
  "failed" on spawn error (checked: Node fires only "error", no "exit", for a missing program); stop key's
  register result reaches the card. Tested with dry runs only (no real clicks/typing); tsc + lint clean; card
  screenshot 0 errors.
- User: "start Phase 3 teach mode". Built: Tasks tab, teach with Ctrl+Alt+S (registered only while teaching),
  step-from-screenshot route, routines saved as text in `data/routines.json`, "Do it with me" runs step by step
  through the existing approval card (auto-next after Yes). Screenshot check moved to `lib/guard.ts` `screenshot()`.
  Tests:
  - Made-up compose screen gave the step: Type "Weekly Report" in Subject box (28 s cold).
  - API cleans newlines, drops empty steps, rejects 0 steps and bad images; foreign Origin → 403.
  - Teach and run screenshots: 0 errors. Run bar fixed after the screenshot showed a wrapped button.
  - Step 1 sent once (dev double-run guarded).
  - Test routine deleted and `data/routines.json` removed (didn't exist before).
  - tsc + lint + files.check clean.
### Open items
- User to try Phase 1 ("wave at me", eye button), Phase 2 (Notepad test), Phase 3 (teach a Notepad task).
- Review leftovers (not asked): saved test for act.ps1 (`automation/act.check.mjs`), walk trigger on ordinary
  "wave", autosave unstaging the user's own staged files.
- Phase 3: teach mode that saves text-only routines.
- Still open from 2026-12-21: reviews, DESIGN.md, Ollama auto-start check, push.

## 2026-12-21 — Swell reads Word and PDF
Status: awaiting user OK
### Instructions from the user
- "Let it read PDF and word."
### Decisions
- Added `mammoth` 1.13.1 (.docx) and `unpdf` 3.1.0 (PDF): original authors, actively maintained, 0 vulnerabilities.
  Not old .doc; scanned PDFs return a "no text found" note. 25 MB cap.
- The 4b model asked permission/paths instead of using the file tools: shared folders now listed in the system
  prompt, plus "use the tools straight away".
### Done
- `lib/files.ts` reads .pdf/.docx; self-check now builds a real PDF and .docx and passes. Live test through the
  app read both correctly. Test data removed; user's 2 memories untouched.
### Open items
- Same as below (reviews, commit).

---

## 2026-12-21 — Renamed to Swell; read-only file access
Status: awaiting user OK
### Instructions from the user
- "Change the name to Swell and give it the ability to access my computer and read files for it to learn."
### Decisions
- Access only to folders the user picks (Files tab, Windows folder picker; `data/settings.json`). Read-only.
  Text files only (txt, md, csv, json, …), first 12,000 characters. Not Word/PDF yet.
- Always hidden: `.env*`, keys (`.pem/.key/.pfx/.p12/.kdbx`), `.ssh`, and names with credential/secret/password/token.
  Whole drives refused. Paths resolved (links, `..`) before the inside-folder check.
- Dev server now binds `127.0.0.1` only (it was reachable from the Wi-Fi). API routes reject other websites'
  Origin (403).
- Chat context raised to 16k tokens so a file fits.
### Done
- `lib/files.ts`, `lib/guard.ts`, `app/api/folders/route.ts`, tools `list_folders`/`list_files`/`read_file`,
  Files tab, "Read: <file>" note in chat. Self-check `node automation/files.check.ts` passes.
- Live test: Swell read a test note, saved 2 facts, couldn't see `.env` or `passwords.txt`. Test data removed.
- The user's own memories kept: "Works at Swell Fitness Gym", "Works at Swell Fitness Gym as a VA" (duplicate-ish).
### Open items
- The user picks real folders to share.
- Word/PDF reading; reviews (`/caveman-review`, `/ponytail-review`, `/security-review`); not committed.

---

## 2026-12-21 — Wave desktop companion v1 (chat + memory)
Status: awaiting user OK
### Instructions from the user
- Build step 1 (chat with memory); delete `qwen3.5:9b`.
- Personality: a "happy wave" from the user's own model, coloured with sky blue features, as the interface that
  sits on the desktop. Voice: playful buddy. Memory page: yes (see and edit).
- Option A: floating desktop companion (Electron). "Let me see."
### Decisions
- Character redrawn as an animated SVG (not a tinted photo): sharp at any size, no background cut-out, can move.
- Name "Wave" was a placeholder; renamed Swell later the same day.
- Electron 45.8.2 runs on this PC (not blocked like the Clerk CLI). npm 11 skipped its download script; ran
  `node node_modules/electron/install.js` by hand.
- Memory via a `remember` tool call (no extra model pass). The model sometimes asks before saving: kept, it's polite.
- PRODUCT.md written. No DESIGN.md yet: palette lives in `app/globals.css` from the wave's colours; font Nunito.
### Done
- `qwen3.5:9b` deleted (16 GB of models left on D:).
- Files: see `docs/CHANGES.md`. Lint + types clean. Chat stream, save, edit/delete tested through the API.
  Screenshots 400×640 open/closed: no console errors, no overflow.
### Open items
- User to try the floating window and give feedback (character, size, position).
- `/impeccable document` to record DESIGN.md; `/caveman-review` + `/ponytail-review` before shipping.
- Chat history is not saved between sessions; markdown not rendered.
- Not committed yet.

---

## 2026-12-21 — Local AI (Ollama) installed and benchmarked
Status: in progress
### Instructions from the user
- The assistant does tasks on request, records + summarises meetings in the background, answers questions so
  the user learns. Later: "an AI present in my PC that I can see and interact with, that learns and helps me."
- Meetings: online (Zoom/Teams/Meet). Runs only on this PC. Tasks: drafts, to-dos from meetings, research,
  connect to apps later.
- No paid Claude API: "use Ollama so it's free", calibrate the PC and pick the model.
### Decisions
- PC: Dell Pro 14, Intel Core Ultra 5 235U, 32 GB DDR5-5600, Intel iGPU (shared RAM), no NVIDIA. Laptop.
- Ollama 0.40.25 per-user. Models on D: (`OLLAMA_MODELS=D:\Ollama\models`, user env).
- Intel iGPU via Vulkan ON (`OLLAMA_IGPU_ENABLE=1`, user env): prompt reading 2-3.5x faster on long input
  (meeting: 4b 51 → 91 tok/s, gpt-oss 24 → 83 tok/s); writing speed unchanged; model load slower (~38 s vs ~20 s).
- Benchmark (`automation/llm-bench.mjs`, writing tok/s, CPU / iGPU):
  `qwen3.5:4b` 10-13 / 11-12, `qwen3.5:9b` ~6 / not run, `gpt-oss:20b` 7-7.4 / 7.4-7.9.
- Quality on the meeting test: gpt-oss:20b got all 5 action items right; 9b said a deferred decision was
  made and missed one action; 4b garbled one item.
- Picks: **chat/drafts/questions = `qwen3.5:4b`** (fast), **meeting summaries = `gpt-oss:20b`** (accurate;
  runs in the background, so speed matters less). 9b dropped: as slow as gpt-oss, less accurate.
- Speech-to-text: Ollama is not used for long recordings; plan local Whisper when the meeting feature is built.
### Done
- Ollama installed (signed installer, Ollama Inc.), 3 models pulled (23 GB on D:), CPU + iGPU benchmarks.
### Open items
- After the next reboot, check Ollama starts by itself (`http://127.0.0.1:11434/api/version`). Once, the app's
  server stopped silently after a restart with iGPU on; started by hand it works.
- Delete `qwen3.5:9b` (6.6 GB) if the user agrees.
- User asked about `ollama launch claude` (Claude Code on a local model): explained it is slow on this PC and
  is not the app; waiting for the user's goal.
- Next build: chat window with memory (v1), then meetings (Whisper + gpt-oss), then tasks/research.

---

## 2026-12-21 — Next.js app created
Status: shipped (7ffc1ad) — pushed to https://github.com/JJSRed/CatAssistant- (private), `main` + `testing`
### Instructions from the user
- "Restart and proceed": create the Next.js app.
- OK to commit. Git author for this repo: Joshua Sarigumba <joshuajaysarigumba@gmail.com> (repo-only config).
### Decisions
- `create-next-app@16.5.3` (same version as Swell Fitness), TypeScript, Tailwind, ESLint, App Router, no `src/`,
  `@/*` alias. Built in a scratch folder (it refuses a non-empty folder), then copied in; template README and
  `.gitignore` left out (ours covers Next.js).
- Dev server pinned to port 3001: the Swell Fitness dashboard already runs on 3000, and the first screenshot
  caught that app by mistake. `preview-shots.mjs` defaults to 3001.
### Done
- `npm install`: 349 packages, 0 vulnerabilities. `npm run lint` clean, `npm run build` passes.
- Screenshots of `/` at 1440 and 390: no console errors, no overflow (the default starter page).
- `graphify update .`: 101 nodes, 10 communities.
### Open items
- Hosting (e.g. Vercel) not set up yet: decide host + URL.
- Decide what the app is for, then `/impeccable` → PRODUCT.md + DESIGN.md before replacing the starter page.
- Host + URL placeholders in `CLAUDE.md`.

---

## 2026-12-21 — Project setup (plugins + workflow from Swell-Fitness_Dashboard)
Status: in progress
### Instructions from the user
- Install all plugins from the previous project (`D:\Dashboard Project\Swell-Fitness_Dashboard`) and create the workflow.
- Project type: Next.js web app. Supabase: no. Git: yes (local `git init`, same branch rules as before).
### Decisions
- Same plugin set as the previous project, but `supabase` turned **off** (not used here).
- ui-ux-pro-max copied from the previous project (already reviewed @ `379cf5c`); hash guard still matches.
- `.claude/preview-shots.mjs` copied from the previous project; page list reset to `/`.
### Done
- `.claude/settings.json`; 7 plugins installed at project scope via the CLI bundled in the VS Code extension.
- `.claude/skills/ui-ux-pro-max/`, `automation/skill-safety.check.mjs` (passes: 50 files unchanged).
- `.gitignore`, `.graphifyignore`, `CLAUDE.md` (workflow), `docs/WORKLOG.md`, `docs/CHANGES.md`.
- `git init` with `main` branch.
### Open items
- Restart Claude Code (or `/reload-plugins`) so the new plugins load.
- Create the Next.js app; then fill the stack/host/URL placeholders in `CLAUDE.md`.
- `graphify update .` once there is code.
- `/impeccable` → PRODUCT.md + DESIGN.md (brand, colours, fonts) before the first UI work.
- `.claude/ux-audit.js` not written yet (the previous project never got one either).
- GitHub repo + `testing` branch: only when the user wants to push.
