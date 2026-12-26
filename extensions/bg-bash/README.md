# Background Bash Extension

Move running bash commands to the background with a keypress (`Ctrl+B`), let the
agent start background bash commands directly (`bash` with `background: true`),
and automatically feed completed task results back into the conversation.

## Usage

### Send a running command to the background

While any agent `bash` tool call or user `!command` / `!!command` is running,
press **`Ctrl+B`**:

- The running process stays alive undisturbed and is promoted to a tracked
  background task (`bg-1`, `bg-2`, ...).
- The foreground tool call finishes immediately so you and the agent can keep
  working, and pressing `Escape` later will not kill the backgrounded process.
- When no bash command is running, `Ctrl+B` passes through unchanged (no
  keybinding conflict).
- While a bash command is running, the footer status shows `ctrl+b to bg` (and
  `bg:<n>` while background tasks are active).

### Live UI & following background output

When one or more bash tasks are running in the background:

- **Above-editor widget (`● Background bash`)**: shows each running task with an
  animated spinner, command, elapsed time, line/byte counts, and the latest
  printed output line (`⎿  ...`). Completed tasks linger briefly with `✓`/`✗`/`■`.
- **Below-editor FleetView list**: Claude Code-style navigable roster (`● main`
  + each background task with elapsed time and output stats).
  - At an empty prompt, press **`↓`** (or **`→`**) to enter the list, **`↑`/`↓`**
    to move the `❯` cursor, **`Enter`** to open and follow live output, **`x`**
    twice to kill a running task, or **`Esc`** to return to the prompt.
  - In Pi's fullscreen mode, hovering moves the `❯` cursor and clicking a row
    opens it directly.
- **Live output viewer**: streams stdout/stderr in real time (preserving ANSI
  colors) with automatic follow-to-bottom.
  - Scroll with **`↑`/`↓`**, **`k`/`j`**, **`PgUp`/`PgDn`**, **`Shift+↑`/`↓`**,
    or mouse wheel/scrollbar (fullscreen mode). Scrolling up pauses follow;
    **`End`** / **`Ctrl+End`** (or clicking `[ ↓ Jump to latest ]`) resumes
    following.
  - Press **`x`** twice to kill a running task from the viewer, or **`Esc`** /
    **`q`** to close. The viewer stays open when a task finishes so you can read
    the final output.
- **Completion cards**: completed background task messages render as compact
  themed cards (`✓`/`✗`, command, exit status, duration, latest output line, and
  log path; expandable with `Ctrl+O`).

### Agent background commands

- `bash({ command, background: true, timeout? })`: starts the command
  asynchronously and returns its task id (`bg-N`), PID, and log file path right
  away.
- `bg_bash({ action: "list" | "status" | "kill", id? })`: lists tasks, reads
  current status and tail output, or kills a running task (`id: "all"` kills
  all).

### Completion delivery

- When a background task finishes (exit, non-zero exit, or timeout), its
  truncated tail output (last 2000 lines / 50KB) and full log file path are
  delivered to the session via `pi.sendMessage(..., { triggerTurn: true, deliverAs: "followUp" })`.
- Backgrounded `!!command` runs stay excluded from LLM context and report
  completion via a UI notification instead.
- All running tasks are killed cleanly on `session_shutdown`.

### Slash command

- `/bg` — open an interactive picker of background tasks (select one to open and
  follow live output; falls back to a text summary in RPC/non-interactive mode).
- `/bg view <id>` (aliases: `open`, `follow`) — open the live output viewer for
  a task (omitting `<id>` opens the sole running/only task).
- `/bg list` — list background tasks and their log files.
- `/bg detach` — move the currently running foreground bash command to the
  background (also works in RPC mode via `{"type": "prompt", "message": "/bg detach"}`,
  where raw terminal keymaps do not reach extensions).
- `/bg kill <id|all>` — stop a running background task (or all of them).

## Testing

    npx vitest run extensions/bg-bash/
