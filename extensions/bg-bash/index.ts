// Background Bash: move a running bash command to the background with Ctrl+B,
// let the agent start background bash commands directly (`bash` with `background: true`),
// and automatically deliver completed task output back to the agent as a message.

import * as piCodingAgent from "@earendil-works/pi-coding-agent";
import {
  getShellConfig,
  type BashOperations,
  type ExtensionAPI,
  type ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey, type ScrollViewScrollbar, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { StringEnum } from "../schema/string-enum.js";
import {
  AbortCommandError,
  BgBashManager,
  DEFAULT_MAX_BYTES,
  DEFAULT_MAX_LINES,
  formatBytes,
  TimeoutError,
  type BgTaskCompletion,
  type BgTaskSummary,
  type OutputTail,
} from "./runner.js";
import { formatElapsedCompact, sanitizeOutputLines } from "./viewer.js";
import { BgBashFleet, BgBashWidget } from "./widgets.js";

const SHELL_COMMAND_ENV_VAR =
  (piCodingAgent as { SHELL_COMMAND_ENV_VAR?: string }).SHELL_COMMAND_ENV_VAR ?? "PI_BASH_COMMAND";

const CUSTOM_MESSAGE_TYPE = "bg-bash";
const STATUS_KEY = "bg-bash";
const UPDATE_THROTTLE_MS = 100;

const bashParameters = Type.Object({
  command: Type.String({ description: "Shell command to execute" }),
  timeout: Type.Optional(
    Type.Number({ description: "Timeout in seconds (optional, no default timeout)" }),
  ),
  background: Type.Optional(
    Type.Boolean({
      description:
        "Start in the background and return a task id immediately; output arrives as a message when complete",
    }),
  ),
});

const bashOutputSchema = Type.Object({
  output: Type.String({ description: "Combined stdout and stderr, possibly truncated" }),
  truncated: Type.Boolean(),
  full_output_path: Type.Optional(Type.String({ description: "Full output, when truncated or backgrounded" })),
  full_output_error: Type.Optional(
    Type.String({ description: "Why full output could not be saved, when saving failed" }),
  ),
  exit_code: Type.Number(),
  wall_time_seconds: Type.Number(),
  background_task_id: Type.Optional(
    Type.String({ description: "Background task id when running asynchronously" }),
  ),
});

const bgManageParameters = Type.Object({
  action: StringEnum(["list", "status", "kill"] as const, {
    description: "list tasks, inspect status/output of one task, or kill a running task",
  }),
  id: Type.Optional(
    Type.String({
      description: "Task id (e.g. bg-1) for status or kill, or 'all' for kill",
    }),
  ),
});

export interface BgBashExtensionOptions {
  /** Override shell resolution (primarily for tests). */
  resolveShell?: () => {
    shell: string;
    args: string[];
    commandTransport?: "argv" | "stdin" | "env";
    envCommandVar?: string;
  };
  /** Override key matcher (defaults to pi-tui's matchesKey). */
  matchKey?: (data: string, keyId: string) => boolean;
}

export default function bgBashExtension(pi: ExtensionAPI, options: BgBashExtensionOptions = {}) {
  let activeCtx: ExtensionContext | undefined;
  let inPrompt = false;
  let unsubscribeTerminalInput: (() => void) | undefined;

  const matchKey = options.matchKey ?? ((data: string, keyId: string) => matchesKey(data, keyId as any));

  const resolveShell =
    options.resolveShell ??
    (() => {
      const settings = safeGetSettings(pi);
      const cfg = getShellConfig(settings?.shellPath);
      return {
        shell: cfg.shell,
        args: cfg.args,
        commandTransport: cfg.commandTransport,
        envCommandVar: SHELL_COMMAND_ENV_VAR,
      };
    });

  const manager = new BgBashManager({
    resolveShell,
    onStateChange: () => updateStatus(),
    onComplete: (done) => deliverCompletion(done),
  });

  const fleet = new BgBashFleet(manager, {
    isPromptActive: () => inPrompt,
    getScrollbarMode: () => getFullscreenScrollbar(pi),
    onStateChange: () => widget.update(),
  });

  const widget = new BgBashWidget(manager, () => fleet.getViewingTaskId());

  function attachUI(ctx: ExtensionContext | undefined): void {
    if (!ctx) return;
    activeCtx = ctx;
    if (ctx.hasUI && ctx.mode !== "rpc") {
      widget.setUICtx(ctx.ui as any);
      fleet.setUICtx(ctx.ui as any);
    }
  }

  // Register custom Claude Code-style completion card renderer for bg-bash messages.
  if (typeof pi.registerMessageRenderer === "function") {
    pi.registerMessageRenderer<BgTaskCompletion>(
      CUSTOM_MESSAGE_TYPE,
      (message, { expanded }, theme) => {
        const done = message.details;
        if (!done) return undefined;
        return new Text(renderCompletionCard(done, expanded, theme), 0, 0);
      },
    );
  }

  function updateStatus(): void {
    const ctx = activeCtx;
    if (!ctx?.hasUI) return;
    const hasFg = manager.hasForeground();
    const bgCount = manager.runningBackgroundCount();
    if (!hasFg && bgCount === 0) {
      ctx.ui.setStatus(STATUS_KEY, undefined);
      return;
    }
    const parts: string[] = [];
    if (bgCount > 0) parts.push(`bg:${bgCount}`);
    if (hasFg) parts.push(ctx.mode === "rpc" ? "/bg detach" : "ctrl+b to bg");
    ctx.ui.setStatus(
      STATUS_KEY,
      ctx.ui.theme.fg(bgCount > 0 ? "warning" : "muted", parts.join(" · ")),
    );
  }

  function deliverCompletion(done: BgTaskCompletion): void {
    if (done.excludeFromContext) {
      // !! commands must stay excluded from LLM context; notify the user directly instead.
      const exitText = done.status === "timed_out" ? "timed out" : `exit ${done.exitCode ?? "?"}`;
      activeCtx?.ui.notify(
        `Background !! task ${done.id} finished (${exitText}, ${done.wallTimeSeconds}s) — ${done.logPath}`,
        done.status === "completed" ? "info" : "warning",
      );
      return;
    }

    pi.sendMessage(
      {
        customType: CUSTOM_MESSAGE_TYPE,
        content: formatCompletionReport(done),
        display: true,
        details: done,
      },
      { triggerTurn: true, deliverAs: "followUp" },
    );
  }

  pi.on("ui_prompt_start", () => {
    inPrompt = true;
  });

  pi.on("ui_prompt_end", () => {
    inPrompt = false;
  });

  pi.on("session_start", (_event, ctx) => {
    attachUI(ctx);
    unsubscribeTerminalInput?.();
    unsubscribeTerminalInput = undefined;

    if (ctx.hasUI && typeof ctx.ui.onTerminalInput === "function") {
      unsubscribeTerminalInput = ctx.ui.onTerminalInput((data) => {
        if (
          !isKeyRelease(data) &&
          !inPrompt &&
          !fleet.isViewerOpen() &&
          manager.hasForeground() &&
          matchKey(data, "ctrl+b") &&
          fleet.editorHasFocus()
        ) {
          const task = manager.backgroundCurrent();
          if (task) {
            ctx.ui.notify(
              `Moved bash command to background (${task.id}, pid ${task.pid ?? "?"}) — ↓ or → to follow`,
              "info",
            );
            return { consume: true };
          }
        }
        return fleet.handleKey(data);
      });
    }

    updateStatus();
  });

  pi.on("session_shutdown", () => {
    unsubscribeTerminalInput?.();
    unsubscribeTerminalInput = undefined;
    fleet.dispose();
    widget.dispose();
    manager.shutdown();
    if (activeCtx?.hasUI) {
      activeCtx.ui.setStatus(STATUS_KEY, undefined);
    }
  });

  // Override built-in bash tool; omits custom renderers so Pi keeps its native bash renderer.
  pi.registerTool({
    name: "bash",
    label: "bash",
    description:
      `Execute a bash command in the current working directory. Returns stdout and stderr. ` +
      `Output is truncated to last ${DEFAULT_MAX_LINES} lines or ${DEFAULT_MAX_BYTES / 1024}KB (whichever is hit first). ` +
      `If truncated, full output is saved to a temp file. Optionally provide a timeout in seconds, ` +
      `or set background: true to run asynchronously and receive the output as a message when it finishes.`,
    promptSnippet: "Execute bash commands (foreground or background)",
    promptGuidelines: [
      "You can inspect PI_* environment variables for current model and session details.",
      "Pass background: true on bash to run long-running or asynchronous commands in the background. Do not poll or sleep waiting for background tasks: their output arrives automatically as a message when complete. Use bg_bash to check live output or kill a running task.",
    ],
    parameters: bashParameters,
    outputSchema: bashOutputSchema,

    async execute(_toolCallId, params, signal, onUpdate, ctx) {
      attachUI(ctx);
      const cwd = ctx?.cwd || process.cwd();
      const settings = safeGetSettings(pi);
      const commandPrefix = settings?.shellCommandPrefix;
      const resolvedCommand = commandPrefix ? `${commandPrefix}\n${params.command}` : params.command;
      const env = buildSessionEnv(ctx);

      if (params.background) {
        const task = await manager.startBackground({
          command: resolvedCommand,
          displayCommand: params.command,
          cwd,
          env,
          timeout: params.timeout,
        });
        const text = formatStartedBackgroundResult(task);
        return {
          content: [{ type: "text" as const, text }],
          details: { backgroundTaskId: task.id, fullOutputPath: task.logPath },
          structuredContent: {
            output: "",
            truncated: false,
            full_output_path: task.logPath,
            exit_code: 0,
            wall_time_seconds: 0,
            background_task_id: task.id,
          },
        };
      }

      // Throttled live output streaming to Pi's native bash renderer while running in foreground.
      let previewText = "";
      let updateTimer: NodeJS.Timeout | undefined;
      let updateDirty = false;
      let lastUpdateAt = 0;

      const emitUpdate = () => {
        if (!onUpdate || !updateDirty) return;
        updateDirty = false;
        lastUpdateAt = Date.now();
        onUpdate({
          content: [{ type: "text", text: previewText }],
          details: undefined,
        });
      };

      const clearUpdateTimer = () => {
        if (updateTimer) {
          clearTimeout(updateTimer);
          updateTimer = undefined;
        }
      };

      const scheduleUpdate = (chunk: Buffer) => {
        if (!onUpdate) return;
        previewText += chunk.toString("utf8");
        if (previewText.length > DEFAULT_MAX_BYTES * 2) {
          previewText = previewText.slice(-DEFAULT_MAX_BYTES);
        }
        updateDirty = true;
        const delay = UPDATE_THROTTLE_MS - (Date.now() - lastUpdateAt);
        if (delay <= 0) {
          clearUpdateTimer();
          emitUpdate();
          return;
        }
        updateTimer ??= setTimeout(() => {
          updateTimer = undefined;
          emitUpdate();
        }, delay);
      };

      onUpdate?.({ content: [], details: undefined });

      try {
        const outcome = await manager.runForeground({
          command: resolvedCommand,
          displayCommand: params.command,
          cwd,
          env,
          timeout: params.timeout,
          signal,
          onData: scheduleUpdate,
        });

        clearUpdateTimer();

        if (outcome.kind === "backgrounded") {
          const text = formatBackgroundedResult(outcome.task, outcome.partialOutput);
          return {
            content: [{ type: "text" as const, text }],
            details: {
              backgroundTaskId: outcome.task.id,
              fullOutputPath: outcome.task.logPath,
            },
            structuredContent: {
              output: outcome.partialOutput,
              truncated: false,
              full_output_path: outcome.task.logPath,
              exit_code: 0,
              wall_time_seconds: outcome.task.wallTimeSeconds,
              background_task_id: outcome.task.id,
            },
          };
        }

        const { text: formattedOutput, details } = formatForegroundOutput(outcome);
        const structuredContent = {
          output: outcome.output,
          truncated: outcome.truncated,
          ...(outcome.truncated && outcome.logPath ? { full_output_path: outcome.logPath } : {}),
          ...(outcome.truncated && outcome.logError ? { full_output_error: outcome.logError } : {}),
          exit_code: outcome.exitCode,
          wall_time_seconds: outcome.wallTimeSeconds,
        };

        if (outcome.exitCode !== 0) {
          return {
            content: [
              {
                type: "text" as const,
                text: appendStatus(formattedOutput, `Command exited with code ${outcome.exitCode}`),
              },
            ],
            details,
            structuredContent,
            isError: true,
          };
        }

        return {
          content: [{ type: "text" as const, text: formattedOutput }],
          details,
          structuredContent,
        };
      } catch (err) {
        clearUpdateTimer();
        if (err instanceof AbortCommandError) {
          throw new Error(appendStatus(err.partialOutput, "Command aborted"));
        }
        if (err instanceof TimeoutError) {
          throw new Error(
            appendStatus(err.partialOutput, `Command timed out after ${err.timeoutSeconds} seconds`),
          );
        }
        throw err;
      }
    },
  });

  // Companion tool to inspect or kill background bash tasks.
  pi.registerTool({
    name: "bg_bash",
    label: "Background Bash",
    description:
      "Inspect or stop background bash tasks started with bash(background: true) or moved to background with Ctrl+B.",
    promptSnippet: "List, inspect, or kill background bash tasks",
    parameters: bgManageParameters,

    async execute(_toolCallId, params): Promise<{
      content: { type: "text"; text: string }[];
      details: Record<string, unknown> | BgTaskSummary;
    }> {
      if (params.action === "list") {
        const tasks = manager.list();
        return {
          content: [{ type: "text" as const, text: formatTaskList(tasks) }],
          details: { tasks },
        };
      }

      if (params.action === "status") {
        if (!params.id) {
          throw new Error("bg_bash status requires an id (e.g. bg-1).");
        }
        const entry = manager.getStatus(params.id);
        if (!entry) {
          throw new Error(`No background bash task with id "${params.id}".`);
        }
        return {
          content: [{ type: "text" as const, text: formatTaskStatus(entry.summary, entry.tail) }],
          details: entry.summary,
        };
      }

      if (params.action === "kill") {
        if (!params.id) {
          throw new Error("bg_bash kill requires an id (e.g. bg-1) or 'all'.");
        }
        if (params.id === "all") {
          const count = manager.killAll(true);
          return {
            content: [
              {
                type: "text" as const,
                text: count > 0 ? `Killed ${count} running background task(s).` : "No running background tasks to kill.",
              },
            ],
            details: { killed: count },
          };
        }
        const entry = manager.getStatus(params.id);
        if (!entry) {
          throw new Error(`No background bash task with id "${params.id}".`);
        }
        const killed = manager.kill(params.id, true);
        return {
          content: [
            {
              type: "text" as const,
              text: killed
                ? `Killed background task ${params.id} (pid ${entry.summary.pid ?? "?"}).`
                : `Task ${params.id} is already ${entry.summary.status}.`,
            },
          ],
          details: { id: params.id, killed },
        };
      }

      throw new Error(`Unknown bg_bash action: ${String(params.action)}`);
    },
  });

  // Also allow backgrounding interactive user `!cmd` / `!!cmd` runs with Ctrl+B.
  pi.on("user_bash", (event, ctx) => {
    attachUI(ctx);
    const operations: BashOperations = {
      exec: async (command, cwd, execOptions) => {
        try {
          const outcome = await manager.runForeground({
            command,
            displayCommand: event.command,
            cwd,
            env: execOptions.env,
            timeout: execOptions.timeout,
            signal: execOptions.signal,
            onData: execOptions.onData,
            excludeFromContext: event.excludeFromContext,
          });
          if (outcome.kind === "backgrounded") {
            execOptions.onData(
              Buffer.from(
                `\n[Moved to background as ${outcome.task.id} (pid ${outcome.task.pid ?? "?"}). Log: ${outcome.task.logPath}]\n`,
                "utf8",
              ),
            );
            return { exitCode: 0 };
          }
          return { exitCode: outcome.exitCode };
        } catch (err) {
          if (err instanceof AbortCommandError) {
            throw new Error("aborted");
          }
          if (err instanceof TimeoutError) {
            throw new Error(`timeout:${err.timeoutSeconds}`);
          }
          throw err;
        }
      },
    };
    return { operations };
  });

  pi.registerCommand("bg", {
    description:
      "Inspect, follow, or manage background bash tasks: /bg [view <id> | list | detach | kill <id|all>]",
    getArgumentCompletions: (prefix) => {
      const trimmed = prefix.trimStart();
      if (trimmed.startsWith("kill ")) {
        const idPrefix = trimmed.slice(5);
        const candidates = [
          "all",
          ...manager
            .list()
            .filter((t) => t.status === "running")
            .map((t) => t.id),
        ];
        const items = candidates
          .filter((c) => c.startsWith(idPrefix))
          .map((c) => ({ value: `kill ${c}`, label: c }));
        return items.length > 0 ? items : null;
      }
      const viewMatch = /^(view|open|follow)\s+(.*)$/.exec(trimmed);
      if (viewMatch) {
        const verb = viewMatch[1]!;
        const idPrefix = viewMatch[2]!;
        const tasks = manager.list().sort((a, b) => {
          if (a.status === "running" && b.status !== "running") return -1;
          if (a.status !== "running" && b.status === "running") return 1;
          return b.startedAt - a.startedAt;
        });
        const items = tasks
          .filter((t) => t.id.startsWith(idPrefix))
          .map((t) => ({
            value: `${verb} ${t.id}`,
            label: `${t.id} (${t.status}) ${t.command.replace(/\s+/g, " ").slice(0, 40)}`,
          }));
        return items.length > 0 ? items : null;
      }
      const subs = ["view", "list", "detach", "kill"].filter((s) => s.startsWith(trimmed));
      return subs.length > 0 ? subs.map((s) => ({ value: s, label: s })) : null;
    },
    handler: async (args, ctx) => {
      attachUI(ctx);
      const parts = args.trim().split(/\s+/).filter(Boolean);
      const sub = parts[0]?.toLowerCase();

      if (!sub) {
        const tasks = manager.list();
        if (tasks.length === 0) {
          ctx.ui.notify("No background bash tasks.", "info");
          return;
        }
        if (
          ctx.hasUI &&
          ctx.mode !== "rpc" &&
          typeof ctx.ui.select === "function" &&
          typeof ctx.ui.custom === "function"
        ) {
          const ordered = [...tasks].sort((a, b) => {
            if (a.status === "running" && b.status !== "running") return -1;
            if (a.status !== "running" && b.status === "running") return 1;
            return b.startedAt - a.startedAt;
          });
          const options = ordered.map((t) => formatPickerOption(t));
          const choice = await ctx.ui.select("Background bash tasks — select to follow", options);
          if (!choice) return;
          const idx = options.indexOf(choice);
          const picked = idx >= 0 ? ordered[idx] : undefined;
          if (picked) {
            await fleet.openViewer(picked.id, ctx.ui as any);
          }
          return;
        }
        ctx.ui.notify(formatTaskList(tasks), "info");
        return;
      }

      if (sub === "list") {
        ctx.ui.notify(formatTaskList(manager.list()), "info");
        return;
      }

      if (sub === "view" || sub === "open" || sub === "follow") {
        let target = parts[1];
        if (!target) {
          const tasks = manager.list();
          const running = tasks.filter((t) => t.status === "running");
          if (running.length === 1) {
            target = running[0]!.id;
          } else if (tasks.length === 1) {
            target = tasks[0]!.id;
          } else if (tasks.length === 0) {
            ctx.ui.notify("No background bash tasks.", "info");
            return;
          } else {
            ctx.ui.notify("Usage: /bg view <id> (or run /bg to pick interactively)", "warning");
            return;
          }
        }
        await fleet.openViewer(target, ctx.ui as any);
        return;
      }

      if (sub === "detach") {
        const task = manager.backgroundCurrent();
        if (!task) {
          ctx.ui.notify("No foreground bash command is currently running.", "info");
          return;
        }
        ctx.ui.notify(
          `Moved bash command to background (${task.id}, pid ${task.pid ?? "?"})`,
          "info",
        );
        return;
      }

      if (sub === "kill") {
        const target = parts[1];
        if (!target) {
          ctx.ui.notify("Usage: /bg kill <id|all>", "warning");
          return;
        }
        if (target === "all") {
          const count = manager.killAll(true);
          ctx.ui.notify(
            count > 0 ? `Killed ${count} running background task(s).` : "No running background tasks.",
            "info",
          );
          return;
        }
        const killed = manager.kill(target, true);
        ctx.ui.notify(
          killed
            ? `Killed background task ${target}.`
            : `No running background task "${target}".`,
          killed ? "info" : "warning",
        );
        return;
      }

      ctx.ui.notify("Usage: /bg [view <id> | list | detach | kill <id|all>]", "warning");
    },
  });
}

function safeGetSettings(
  pi: ExtensionAPI,
): { shellPath?: string; shellCommandPrefix?: string; fullscreenScrollbar?: string } | undefined {
  try {
    return typeof pi.getSettings === "function" ? (pi.getSettings() as any) : undefined;
  } catch {
    return undefined;
  }
}

function getFullscreenScrollbar(pi: ExtensionAPI): ScrollViewScrollbar {
  const mode = safeGetSettings(pi)?.fullscreenScrollbar;
  return mode === "always" || mode === "hidden" ? mode : "auto";
}

function formatPickerOption(task: BgTaskSummary): string {
  const icon =
    task.status === "running"
      ? "●"
      : task.status === "completed"
        ? "✓"
        : task.status === "killed"
          ? "■"
          : "✗";
  const elapsed = formatElapsedCompact((task.endedAt ?? Date.now()) - task.startedAt);
  const state =
    task.status === "running"
      ? `running · ${elapsed} · ${task.totalLines} lines`
      : task.status === "completed" || task.status === "failed"
        ? `exit ${task.exitCode ?? "?"} · ${elapsed}`
        : `${task.status} · ${elapsed}`;
  const cmd = task.command.replace(/\s+/g, " ").trim();
  const cmdDisplay = cmd.length > 60 ? `${cmd.slice(0, 59)}…` : cmd;
  return `${icon} ${task.id}  ${cmdDisplay}  (${state})`;
}

export function renderCompletionCard(
  done: BgTaskCompletion,
  expanded: boolean,
  theme: { fg(color: string, text: string): string; bold?(text: string): string },
): string {
  const isError =
    done.status === "failed" || done.status === "timed_out" || done.status === "error";
  const icon =
    done.status === "completed"
      ? theme.fg("success", "✓")
      : done.status === "killed"
        ? theme.fg("dim", "■")
        : theme.fg("error", "✗");

  const outcome =
    done.status === "timed_out"
      ? "timed out"
      : done.status === "error"
        ? `error: ${done.error ?? "unknown"}`
        : done.status === "killed"
          ? "killed"
          : `exit ${done.exitCode ?? "?"}`;

  const bold = (s: string) => (typeof theme.bold === "function" ? theme.bold(s) : s);
  const cmd = done.command.replace(/\s+/g, " ").trim();
  const cmdDisplay = cmd.length > 80 ? `${cmd.slice(0, 79)}…` : cmd;

  const stats: string[] = [outcome, `${done.wallTimeSeconds}s`];
  if (done.totalLines > 0) {
    stats.push(`${done.totalLines} line${done.totalLines === 1 ? "" : "s"} (${formatBytes(done.totalBytes)})`);
  }

  const lines: string[] = [
    `${icon} ${bold(done.id)}  ${theme.fg("muted", cmdDisplay)} ${theme.fg("dim", "·")} ${theme.fg(isError ? "error" : "dim", stats.join(" · "))}`,
  ];

  const outputLines = sanitizeOutputLines(done.output);
  if (expanded) {
    if (outputLines.length === 0) {
      lines.push(`  ${theme.fg("dim", "(no output)")}`);
    } else {
      const MAX_EXPANDED = 40;
      const shown = outputLines.slice(-MAX_EXPANDED);
      if (outputLines.length > MAX_EXPANDED) {
        lines.push(
          `  ${theme.fg("dim", `… (${outputLines.length - MAX_EXPANDED} earlier lines omitted)`)}`,
        );
      }
      for (const l of shown) {
        lines.push(`  ${l}`);
      }
    }
  } else {
    const preview = done.lastLine || (outputLines.length > 0 ? outputLines[outputLines.length - 1]! : "(no output)");
    const clamped = preview.length > 100 ? `${preview.slice(0, 99)}…` : preview;
    lines.push(`  ${theme.fg("dim", `⎿  ${clamped}`)}`);
  }

  if (done.logPath) {
    lines.push(`  ${theme.fg("muted", `log: ${done.logPath}`)}`);
  }

  return lines.join("\n");
}

function buildSessionEnv(ctx: ExtensionContext | undefined): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.PI_SESSION_ID;
  delete env.PI_SESSION_FILE;
  delete env.PI_PROVIDER;
  delete env.PI_MODEL;
  delete env.PI_REASONING_LEVEL;
  if (!ctx) return env;
  const sessionId = ctx.sessionManager?.getSessionId?.();
  if (sessionId) env.PI_SESSION_ID = sessionId;
  const sessionFile = ctx.sessionManager?.getSessionFile?.();
  if (sessionFile) env.PI_SESSION_FILE = sessionFile;
  if (ctx.model) {
    env.PI_PROVIDER = ctx.model.provider;
    env.PI_MODEL = ctx.model.id;
  }
  if (ctx.thinkingLevel) {
    env.PI_REASONING_LEVEL = ctx.thinkingLevel;
  }
  return env;
}

function appendStatus(text: string, status: string): string {
  return text ? `${text}\n\n${status}` : status;
}

function formatForegroundOutput(outcome: {
  output: string;
  truncated: boolean;
  truncatedBy: "lines" | "bytes" | null;
  totalLines: number;
  outputLines: number;
  totalBytes: number;
  outputBytes: number;
  logPath?: string;
  logError?: string;
}): { text: string; details: Record<string, unknown> | undefined } {
  let text = outcome.output || "(no output)";
  if (!outcome.truncated) {
    return { text, details: undefined };
  }

  const startLine = Math.max(1, outcome.totalLines - outcome.outputLines + 1);
  const endLine = outcome.totalLines;
  const fullRef = outcome.logError
    ? `Could not save the full output: ${outcome.logError}`
    : outcome.logPath
      ? `Full output: ${outcome.logPath}`
      : "";

  const suffix =
    outcome.truncatedBy === "lines"
      ? `[Showing lines ${startLine}-${endLine} of ${outcome.totalLines}.${fullRef ? ` ${fullRef}` : ""}]`
      : `[Showing lines ${startLine}-${endLine} of ${outcome.totalLines} (${formatBytes(DEFAULT_MAX_BYTES)} limit).${fullRef ? ` ${fullRef}` : ""}]`;

  text += `\n\n${suffix}`;
  return {
    text,
    details: {
      truncation: {
        content: outcome.output,
        truncated: true,
        truncatedBy: outcome.truncatedBy,
        totalLines: outcome.totalLines,
        totalBytes: outcome.totalBytes,
        outputLines: outcome.outputLines,
        outputBytes: outcome.outputBytes,
        lastLinePartial: false,
        firstLineExceedsLimit: false,
        maxLines: DEFAULT_MAX_LINES,
        maxBytes: DEFAULT_MAX_BYTES,
      },
      ...(outcome.logPath ? { fullOutputPath: outcome.logPath } : {}),
      ...(outcome.logError ? { fullOutputError: outcome.logError } : {}),
    },
  };
}

function formatStartedBackgroundResult(task: BgTaskSummary): string {
  return [
    `Started background bash task ${task.id} (pid ${task.pid ?? "?"}).`,
    `Command: ${task.command}`,
    `Log file: ${task.logPath}`,
    "Its result will be delivered automatically when it finishes. Do not poll or sleep waiting for it.",
  ].join("\n");
}

function formatBackgroundedResult(task: BgTaskSummary, partialOutput: string): string {
  const note = `[Moved to background as task ${task.id} (pid ${task.pid ?? "?"}). Log file: ${task.logPath}. Its result will be delivered automatically when it finishes.]`;
  return partialOutput ? `${partialOutput}\n\n${note}` : note;
}

export function formatCompletionReport(done: BgTaskCompletion): string {
  const outcome =
    done.status === "timed_out"
      ? "timed out"
      : done.status === "error"
        ? `error: ${done.error ?? "unknown"}`
        : `exit ${done.exitCode ?? "?"}`;

  const header = [
    `Background bash task ${done.id} finished (${outcome}, ${done.wallTimeSeconds}s).`,
    `Command: ${done.command}`,
    `Log file: ${done.logPath}`,
  ].join("\n");

  let body = done.output || "(no output)";
  if (done.truncated) {
    const startLine = Math.max(1, done.totalLines - done.outputLines + 1);
    body += `\n\n[Showing lines ${startLine}-${done.totalLines} of ${done.totalLines}. Full output: ${done.logPath}]`;
  }
  return `${header}\n\n${body}`;
}

function formatTaskList(tasks: BgTaskSummary[]): string {
  if (tasks.length === 0) return "No background bash tasks.";
  return tasks
    .map((t) => {
      const state =
        t.status === "running"
          ? `running (${t.wallTimeSeconds}s, pid ${t.pid ?? "?"})`
          : t.status === "completed" || t.status === "failed"
            ? `${t.status} (exit ${t.exitCode ?? "?"}, ${t.wallTimeSeconds}s)`
            : `${t.status} (${t.wallTimeSeconds}s)`;
      return `- ${t.id} [${state}] ${t.command}\n  log: ${t.logPath}`;
    })
    .join("\n");
}

function formatTaskStatus(summary: BgTaskSummary, tail: OutputTail): string {
  const lines = [
    `Task: ${summary.id}`,
    `Status: ${summary.status}${summary.exitCode !== null ? ` (exit ${summary.exitCode})` : ""}`,
    `PID: ${summary.pid ?? "?"}`,
    `Elapsed: ${summary.wallTimeSeconds}s`,
    `Command: ${summary.command}`,
    `Log file: ${summary.logPath}`,
    "",
    tail.content || "(no output yet)",
  ];
  if (tail.truncated) {
    lines.push(
      "",
      `[Showing last ${tail.outputLines} of ${tail.totalLines} lines. Full output: ${summary.logPath}]`,
    );
  }
  return lines.join("\n");
}
