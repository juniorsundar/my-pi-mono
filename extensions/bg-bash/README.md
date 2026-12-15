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

- `/bg` or `/bg list` — list background tasks and their log files.
- `/bg detach` — move the currently running foreground bash command to the
  background (also works in RPC mode via `{"type": "prompt", "message": "/bg detach"}`,
  where raw terminal keymaps do not reach extensions).
- `/bg kill <id|all>` — stop a running background task (or all of them).

## Testing

    npx vitest run extensions/bg-bash/
