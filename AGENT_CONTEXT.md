# Agent Context
_Last updated: 2026-12-20 (develop, pushed). History: CHANGELOG.md (older: CHANGELOG-archive.md, not read by sessions); requirements: spec.md; reasons: DECISIONS.md; structure: ARCHITECTURE.md, PROJECT_MAP.md; third-party file: DEPENDENCIES.md; git rules: git-instructions.md._

## What This Project Is
Local web GUI for the Claude Code CLI (Hebrew/RTL, looks like the Desktop Code tab). Zero-npm-dependency Node.js server keeps one long-lived `claude -p --input-format stream-json --output-format stream-json` process per session and uses the CLI's control protocol. Built for a corporate Windows machine (closed/offline, no other terminal); target model is LOCAL (qwen via Ollama at `ANTHROPIC_BASE_URL`), Claude Code 2.1.246 (`npm pack @anthropic-ai/claude-code-win32-x64@2.1.246`). The dev machine runs the same CLI against Anthropic.

## Current State
- Shipped: everything in spec.md (674 tests pass: `node --test "test/*.test.js"`). Verified only against the fake CLI / fake Ollama (+ real 2.1.246/2.1.308-314 on the dev machine). NOT verified on the real closed machine: see the full list in CHANGELOG-archive.md ("Moved from AGENT_CONTEXT.md").
- Known limits and accepted security issues (closed network, single user: no auth on 127.0.0.1, cross-site GET mostly closed by `X-Claude-Gui: 1`): ARCHITECTURE.md -> Security; full lists in the archive.
- Size budget ~150 lines per file; none over since 2026-12-08 (new logic goes into new modules).

## Standing Rules (set by the user)
- Workflow: develop is pushed; main is untouched until the user tests on the closed machine; `.claude/worktrees/` agent worktrees are cleaned only after that; the user deletes `C:\repo` himself; the user's `config.json` / `config.json.bak` are never committed or edited.
- ALL manual checks on the real machine are run by the user while using the app, not by the agent; only fix what he reports.
- Accessibility pass: declined by the user. PR links: skipped (on-prem Azure DevOps, closed network).
- The CLI is the source of truth, GUI only displays (DECISIONS.md 2026-10-29): follow the CLI; a departure is said out loud and written to DECISIONS.md.
- Defaults decided without a question (spec.md / DECISIONS.md): D5, D6, D7, D9 and the 2026-10-30 / 11-16 / 11-19 ones; tell the user.

## Entry Points
- `server.js` (loopback HTTP); `public/js/app.js` (ES modules, no build; `public/vendor/highlight/` as classic scripts).
- Run: `node server.js` -> http://127.0.0.1:3737; set `claudePath`, `model`, `env` and optional keys in `config.json`. Restart after pulling (API routes load at startup; `public/` reads from disk).
- Tests: `node --test test/*.test.js` (bare-folder form fails on Node 22); use temp `CLAUDE_GUI_DATA` / `CLAUDE_CONFIG_DIR`.
- No API key: `CLAUDE_GUI_CONFIG=dev/config.fake.json CLAUDE_GUI_DATA=<temp> node server.js` (port 3738); `dev/fake-claude.js`, `dev/fake-ollama.js`.

## Key Patterns
- CLI event format only in `lib/event-translator.js` (+ `lib/task-events.js` for task events); control calls in `lib/cli-process.js`; optional flags only if `--help` lists them (`lib/cli-capabilities.js`).
- One UI update path: broadcast -> SSE (`event-hub.js`, per-tab filter `lib/sync/subscriptions.js`) -> `public/js/events.js` -> views. Browser `fetch` to `/api/` goes through `public/js/api.js`.
- Browser reaches Claude's files only via `lib/claude-files.js` kinds and `lib/cli-commands.js`; all git via `lib/git/run.js` under the repo lock; the conversation is the CLI's file (never store items; `pushExtra` for GUI-only).
- Features get their own folder; ONE context-percentage function (`public/js/context/context-info.js`); significant actions are confirmed, never blocked (`risk.js`); UI never waits for the CLI (`peek*`, `ifRunning`).
- Per-area gotchas (model gate, rewind, worktrees, panes, shell, schedule, sidebar, files, etc.): **read the area's line in GOTCHAS.md before changing it.**

## Last Changes
- 2026-12-20 Transcript modal fallback (browser items only) now starts with a warning notice; the file route was verified on the real subagent files (prompt + text present). Restart the server after pulling.
- 2026-12-20 Subagent "הצגת תמלול" now shows the FULL conversation read from the CLI's subagent file (route `subagent-transcript`, `lib/transcripts/subagent-transcript.js`); live items only as fallback.
- 2026-12-20 The "הצגת תמלול" modal is live while the task runs (`tasks/transcript-live.js`, `transcript-draw.js`; server cache `transcripts/stamp-cache.js`); not browser-checked.
- 2026-12-20 Tasks: collapsed row = chevron (start) + title + all badges (`taskBadges`), "הצגת תמלול" modal for subagents (`tasks/subagent-transcript.js`, `transcript-dialog.js`).
- 2026-12-17 Clawd acts out the session status (thinking, laptop, walking, waving, stalled, cheer on done, worry on error): `clawd/anims.js` + `director.js` + `activity.js`, hand-drawn tables from `dev/clawd-poses/` and Desktop's walking port
- 2026-12-17 UI restyle toward Claude Desktop: neutral palette in `tokens.css` + `public/css/desktop-theme.css` (shell), `desktop-chat.css` (conversation), `welcome.css` (welcome page laid out like Desktop, command buttons removed), loaded last; needs the user's visual check (Edge, real sessions, split view, dialogs).
- 2026-12-17 Clawd perched on the composer with Desktop's Lottie animations ported to frame tables (`public/js/clawd/`, regenerate with `dev/clawd-lottie.js` from Desktop's JSON); welcome crab removed; RTL fixes for empty inputs and folder chips. Then the working line's crab removed (one crab while working, user decision); every crab is now still (`crab.js`).
- 2026-12-15 Browser extension `extension/` (side panel = the GUI in a frame, page context, skills by page address), then a second pass the same day (exact origins, page text read at send, one panel per window, fixes); spec "Browser extension", DECISIONS.md. Headless Chrome/Edge check: CDP `Extensions.loadUnpacked` over `--remote-debugging-pipe` + `--enable-unsafe-extension-debugging` (branded Chrome ignores `--load-extension`).
- 2026-12-09 Side pane area simplified: one top bar button, browser-like wrapping tabs with "+" and hide (user decision).
- 2026-12-09 `launch.json` and the Files-tree menu aligned with the Desktop docs.
- 2026-12-09 Scoped worktree record cleanup; Stop-hook cost kept (negligible).
- 2026-12-09 `restricted` guarded on every path, CLI-reported refused modes pulled back; purge deletes that folder's GUI sessions.
- 2026-12-08 CLI 2.1.314 flags: hook rows + subagent text, scheduled `noPrompts`, `restricted`/`bare`, plugin dirs, `claude purge`.

## Next Steps (detail: spec.md; DECISIONS.md)
- [ ] First real-machine run: adjust `lib/event-translator.js`, check `/api/models` and the health dot, vision, files, imports, split view.
- [ ] Real Ollama context window (`/api/show`, `/api/ps`), ring, 70% warning, "סכם ונקה".
- [ ] Real CLI 2.1.246: `--settings` Stop hook, `--tools`, `mcp_toggle`, timestamps, rewind, `/btw`, elicitation, fallback model.
- [ ] Windows (real machine): keep-awake, DST/sleep, scheduled `rule`, dev servers, editor, commit/push, worktree lock, terminals.
- [ ] Manual checks (user) of hook rows, the `noPrompts` form, restricted/bare, plugin dirs, purge and its session cleanup, launch.json dialog / attach entries / Files-tree menu (also on 2.1.246: `dontAsk` path, `restricted` hidden), and a browser check of subagent rows and of the "הצגת תמלול" modal (full conversation from the CLI file; and, since 2026-12-20, running-first order, the kind filter, the "running now" filter, collapsing cards, "+N נוספות" in the rail card and the "פעולות" block) in the /tasks panel and pane: known window, unknown window, nested depth, prompt staying open across redraws; background subagents and non-Haiku models untested. Also visual checks: light theme, narrow window, dark chat folder, Edge preview, Hebrew keyboard shortcuts.
- [ ] Manual checks (user) of the browser extension: the real side panel from the toolbar button, right-click asks (page / selection, also inside a frame), two windows, a TFS page and its skills, server stopped then started, an old server (stale note); open question: let the Preview pane render inside the panel (widen its `frame-ancestors`)?
- [ ] At the end of development: build one self-contained Hebrew RTL HTML manual-test checklist (pass/fail/skip, notes, localStorage, print report).
