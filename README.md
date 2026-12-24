# Lisa Muscu

**New address (not live yet):** `muscu-lisa.fr`

> **[update à venir]** — this README is being updated while the app moves off Lovable to its own domain.

> A mobile-first PWA for hybrid strength training (weightlifting + calisthenics) — first built by prompting on Lovable, then rebuilt as a real engineering project with Claude Code.

**Stack:** React, TypeScript, Tailwind CSS, Vite, Vitest
**100% local-first** — no data ever leaves the device, no accounts, no backend

---

## Why this project

Mainstream fitness apps (Hevy, Strong...) handle two things poorly, which I need on a daily basis:
- **hybrid sessions**, mixing loaded lifts and bodyweight work in the same workout,
- **programmed progressive overload** — not just on one lift, but on any exercise: 5/3/1, Cluster sets, EMOM.

Instead of working around this with a spreadsheet, I built my own tool: usable in a few seconds at the gym, even offline, with data I fully own (JSON export/import, no cloud lock-in).

A small circle of training friends — about ten people — use it daily today and send me regular feedback.

---

## A project in two phases

**March → May 2026 — Lovable.** The project starts as prompting: I describe what I want, Lovable.dev generates the code. What got built in this phase: the three-tab shell (Calendar / Session / Stats), the data model, the first 5/3/1 cycle (squat only), supersets, drag-and-drop reordering.

**July 2026 → present — Claude Code.** I stop using Lovable entirely and move to Claude Code, pair-programming directly in the code instead of prompting a no-code layer. This shift enabled a different level of rigor — not just more features, but a real engineering layer underneath:

- **A `CLAUDE.md`** documenting the actual architecture (no Redux/Context — a single source of truth in `useState`, persisted to `localStorage`), known pitfalls, and hard rules (e.g. never touch real user data without explicit confirmation).
- **Five hand-written Claude Code hooks** (`.claude/hooks/`), intercepting AI actions before/after execution:
  - `data-risk-guard` — detects when a change touches the stored data shape (`storage.ts`, `types.ts`, migration logic) and **blocks `git push`** until I've explicitly confirmed I exported a JSON backup. Protects real logged sessions — mine and my friends'.
  - `ci-guard` — the repo pushes straight to `main` with no Pull Request, so CI can only report a failure *after* the push already happened. This hook replays the same typecheck + test suite locally and denies the push outright if either fails.
  - `version-bump` — auto-increments the app version on every commit, shown in the app itself, so I can tell which build a friend's phone is actually running.
  - `session-continuity` — snapshots the in-progress task list and git status before a context compaction would otherwise erase that state, so long work sessions survive without losing the thread.
  - `demo-data-guard` — the built-in recruiter demo (see below) hand-authors a full fake dataset rather than deriving it from the schema; this hook nudges (non-blocking) to keep the demo data in sync whenever the underlying data types change, so the demo never silently drifts out of date.
- **A design skill** (`impeccable`) with its own `PRODUCT.md` (persona, positioning, product principles) as the source of truth for UI/UX decisions, instead of improvising per screen.
- **A real automated test suite** — 21 `*.test.ts` files (Vitest), one per business-logic module, run on every push.
- **All calculation logic isolated and unit-tested** in `src/lib/` — see Features below.

This shift is what made it possible to generalize 5/3/1 beyond squat, add Cluster/EMOM/dropsets/cardio/strength standards, and industrialize reliability across the board (tests, data safety guardrails, CI).

Claude Code training/certification: **Claude Code in Action** — completed. **Claude Code Foundation Architect** — scheduled for late September 2026.

---

## Screenshots

### Then vs. now

| Lovable era (Mar–May 2026) | Claude Code era (Jul 2026–) |
|---|---|
| ![Squat-only 5/3/1, English UI, "Edit with Lovable" watermark](docs/captures-readme/squat-cycle.png) | ![5/3/1 generalized to any exercise, contextual RPE reminder, live timer](docs/captures-readme/active-session-rpe.png) |
| ![Single squat PR](docs/captures-readme/stats-records.png) | ![Full PR board across every lift, theoretical vs. actual 1RM](docs/captures-readme/stats-force.png) |

### More screens

| Home | Session picker |
|---|---|
| ![Home screen](docs/captures-readme/home.png) | ![Session picker with training methods](docs/captures-readme/session-list.png) |

---

## Features

### Training methods
- **5/3/1 generalized to any exercise** (not just squat) — per-exercise Training Max, cycle auto-advances and resets (+2.5 kg default, configurable)
- **Cluster sets** and **EMOM**, overridable per session without touching the exercise's default config
- **Dropsets** — cascade calculated from the set actually performed in-session, not from a theoretical Training Max
- **Supersets** — two exercises share a set count while keeping fully independent load/progression history
- **Freeform sessions**, mixing any of the above in the same workout

### Active session
- Global timer, persists even when switching tabs or leaving the installed PWA
- Contextual reminders: last session's load, personal record by rep count
- Smart auto-fill for load entry
- Per-set RPE on Strength-tagged exercises, per-exercise RPE for everything else
- Suggested warmup, progressive up to working weight
- Non-blocking rest-timer beep (Web Audio API), iOS-compatible

### Data & analytics
- Theoretical 1RM (Epley formula for progression tracking, Brzycki for Training Max — deliberately two distinct formulas for two distinct purposes)
- Personal record detection
- Direct comparison against French reference strength standards

### Other
- Free-text notes parser → paste your session notes, get a structured workout (reused in onboarding and settings)
- JSON export/import for backup
- Shareable session-summary image (rendered via `<canvas>`)

---

## Architecture & tooling

Built with [Claude Code](https://claude.com/claude-code) in direct pair-programming — not just prompting a no-code layer.

- **Local-first**: persistence in `localStorage`, no network calls to an application server, no backend dependency. JSON export/import as the only backup mechanism.
- **Business logic isolated and unit-tested**: every calculation rule (5/3/1 progression, Cluster/EMOM %TM, dropset cascade, weight rounding, Epley/Brzycki 1RM...) lives in a pure module (`src/lib/*.ts`), no React dependency, with a colocated test file (Vitest). 21 test files total, run on every push.
- **CI pipeline** (GitHub Actions): every push to `main` triggers a TypeScript typecheck, the full test suite, and a production build — before the code is even eligible for deployment.
- **Local pre-commit guardrails**: the repo pushes straight to `main` with no PR, so CI can only catch a failure *after* the push. Claude Code hooks replay the same checks (typecheck + tests) locally before the push leaves the machine, and deny it on failure — one hook additionally detects any change to the stored-data schema or migration logic and requires explicit confirmation before pushing, so a real user's already-logged sessions are never put at risk.
- **Isolated UI iteration**: visual changes are iterated on in a dedicated git worktree, previewed live in the browser, before merging to `main` — lets me experiment without risking a regression on the main branch.
- **Installable PWA**: manifest (icons, name, standalone mode) via `vite-plugin-pwa`, offline-capable, installs to the home screen with no app store.
- **Claude Code workflow beyond simple prompting**: Plan Mode to validate an implementation approach before touching code on higher-risk changes, Auto Mode for autonomous execution on low-stakes tasks, long-running sessions managed through context compaction — 250+ commits total, spread across dozens of distinct work sessions with no loss of continuity.

---

## License

All rights reserved — see [LICENSE](LICENSE). This is a personal/portfolio project; the code is shown as evidence of work, not offered for reuse.
