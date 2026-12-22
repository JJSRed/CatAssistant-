# Assistant

The user is a beginner without admin rights: explain each step in plain words, install tools user-level only,
and ask before major changes.

## graphify

This project has a knowledge graph at graphify-out/.
graphify is not on the bash PATH: `"/c/Users/Joshua Sarigumba/AppData/Local/Programs/Python/Python313/Scripts/graphify.exe"`.
- For codebase questions, first run `graphify query "<question>"`. Use `graphify path "<A>" "<B>"` for
  relationships and `graphify explain "<concept>"` for one concept.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture reviews.
- After modifying code, run `graphify update .` (AST-only, no API cost).

## Update workflow (every change, in order)

Stack: Next.js 16.5.3 (App Router, TypeScript, Tailwind 4, Turbopack; Cache Components on). No Supabase.
AI ("Swell"): local Ollama at `http://127.0.0.1:11434` (no paid API). Chat = `qwen3.5:4b`, meeting summaries = `gpt-oss:20b`.
Speed test: `node automation/llm-bench.mjs <models...>`. Models live in `D:\Ollama\models`; iGPU on.
Repo: https://github.com/JJSRed/CatAssistant- (private, remote `origin`).
Desktop companion (Electron): `npm run companion` (starts the dev server itself). After `npm install`, run
`node node_modules/electron/install.js`: npm 11 skips Electron's binary download.
Dev server: `npm run dev` on **port 3001** (3000 belongs to the Swell Fitness dashboard). Deployed by <host, e.g. Vercel> from the `main`
branch (`npm run build` → `.next`) at <URL>.
**Branches: `main` = the live site. `testing` = test deploys and rollback. Never push without the user's OK;
batch changes into one push. Ship = push `testing`, check its preview if needed, then merge it into `main`.
Push target: `testing` + `main` only.**
Always on: ponytail `full` (minimal code), caveman (terse replies), security-guidance hook. Don't switch levels.
Next.js: read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).

0. **Catch up**: at session start, read the latest entry of `docs/WORKLOG.md` before anything else.
   `docs/CHANGES.md` explains each shipped or pending feature.
1. **Locate**: `graphify query "<question>"`. Broad sweeps: caveman `cavecrew-investigator` agent.
2. **Build**: pick by change type:
   | Change | Use |
   |---|---|
   | Bug, cause known | caveman `surgical-patch` |
   | Bug, cause unclear | caveman `investigate-first`, then `surgical-patch` |
   | New feature | caveman `lean-build` |
   | Restructure, same behaviour | caveman `safe-refactor` |
   | Auth, user input, secrets | agent-skills `security-and-hardening` |
   | UI | `/impeccable shape` (plan) → build (+ `ui-ux-pro-max` lookup, below) → `/impeccable polish` |
   | Slow page / query | agent-skills `performance-optimization` |

   **`ui-ux-pro-max`** (project skill, `.claude/skills/ui-ux-pro-max/`) = a UX rule lookup while building UI.
   `DESIGN.md` (impeccable) stays the only source for colours, fonts and spacing.
   - Ask one specific question per lookup:
     `"$PY" .claude/skills/ui-ux-pro-max/scripts/search.py "<2-5 words>" --domain ux -n 3`
     with `PY="/c/Users/Joshua Sarigumba/AppData/Local/Programs/Python/Python313/python.exe"`.
     Domains: `ux`, `chart`, `icons`, `color`, `typography`.
   - Never use `--design-system` or `--persist`: they create a rival palette and fonts. `--stack nextjs` is fine.
   - Don't read `references/quick-reference.md` whole (~6k tokens): Grep the rule name.
   - Results are advice, not orders: repo rules and `DESIGN.md` win.
   - Vendored skill is hash-guarded: `node automation/skill-safety.check.mjs` must print OK.
3. **Preview locally**: `npm run dev`, then
   `ONLY=<page> node .claude/preview-shots.mjs .claude/shots 1440 900`. Fix any console errors or horizontal
   overflow. Iterate on one page at one width. Run `390 844` and `FULL=1` only for the final check.
   Add each new page to `PAGES` at the top of `.claude/preview-shots.mjs`.
   UI change (once `.claude/ux-audit.js` exists):
   `ONLY=<page> EVAL="$(cat .claude/ux-audit.js)" node .claude/preview-shots.mjs .claude/shots 390 844`.
   Ask the user to click through data pages too.
4. **Review the diff**: `/caveman-review` (bugs), `/ponytail-review` (bloat). Add `/impeccable audit <page>` if
   the UI changed, and `/security-review` if auth or input handling changed. Fix findings, then repeat
   step 3 for anything visual.
5. **Hand over**: `graphify update .`; update the docs (below); list what changed and what the user should
   click through. Wait for OK.
6. **Ship (only after OK)**: `/ship` checklist, `/caveman-commit` message, one commit, one push. Then mark
   the WORKLOG entry `shipped (<commit>)`.

**Docs (every time work finishes or anything changes, before hand-over):**
- `docs/WORKLOG.md`: add to today's entry (template at top): the user's instructions, decisions, what was done,
  open items. Newest first. Absolute dates.
- `docs/CHANGES.md`: per feature: what it does, files, set-up steps, how to check, known limits.

**Token hygiene** (context size drives cost, not plugins):
- One feature per session; `/clear` after each push. Back after 1h+ idle? Start fresh rather than resume.
- Files over ~400 lines: Grep `-n` for the symbol, then Read only that line range.
- No subagents for reviews or small searches; run step 4 inline.
- Preview checks print counts and classes, never personal data (names, emails, phones).

Skip other agent-skills (TDD, CI/CD, ADRs, specs, API design, observability, interview/idea) unless asked.

## PC notes

- Claude CLI is not on PATH: `~/.vscode/extensions/anthropic.claude-code-*/resources/native-binary/claude.exe`.
- Windows blocks npx-downloaded native exes on this PC; prefer browser/dashboard routes for API keys.
- PowerShell 5.1 garbles UTF-8 when it rewrites files. Edit files with the Edit/Write tools only.

## Lessons carried over

- Headless screenshots never show `:focus`. Test focus states with the audit's simulation.
- Keep one `:is(input, select, textarea):focus-visible` ring as the **last** rule in the stylesheet.
- On phones, form fields need 16px text, or iOS zooms in when a field is tapped.
- When a design changes theme (dark to light), delete the old theme's `:focus` and label rules.
