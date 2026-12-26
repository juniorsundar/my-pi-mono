import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { constants as fsConstants, createWriteStream, type WriteStream } from "node:fs";
import { access as fsAccess } from "node:fs/promises";
import { constants as osConstants, tmpdir } from "node:os";
import { join } from "node:path";

export const DEFAULT_MAX_LINES = 2000;
export const DEFAULT_MAX_BYTES = 50 * 1024;
const MAX_TIMEOUT_MS = 2_147_483_647;
const EXIT_STDIO_GRACE_MS = 100;
const KILL_ESCALATION_MS = 2000;

export type BgTaskStatus =
  | "running"
  | "completed"
  | "failed"
  | "timed_out"
  | "killed"
  | "error";

export interface ShellSpawnSpec {
  shell: string;
  args: string[];
  commandTransport?: "argv" | "stdin" | "env";
  envCommandVar?: string;
}

export interface BgTaskSummary {
  id: string;
  command: string;
  cwd: string;
  pid: number | undefined;
  status: BgTaskStatus;
  exitCode: number | null;
  startedAt: number;
  endedAt: number | undefined;
  wallTimeSeconds: number;
  logPath: string;
  excludeFromContext: boolean;
  totalLines: number;
  totalBytes: number;
  lastLine: string;
}

export type BgTaskEvent =
  | { type: "data"; id: string; chunk: Buffer }
  | { type: "change"; id?: string };

export interface OutputTail {
  content: string;
  truncated: boolean;
  truncatedBy: "lines" | "bytes" | null;
  totalLines: number;
  outputLines: number;
  totalBytes: number;
  outputBytes: number;
}

export interface BgTaskCompletion extends BgTaskSummary {
  output: string;
  truncated: boolean;
  truncatedBy: "lines" | "bytes" | null;
  totalLines: number;
  outputLines: number;
  totalBytes: number;
  outputBytes: number;
  logError?: string;
  error?: string;
}

export type ForegroundOutcome =
  | {
      kind: "completed";
      exitCode: number;
      output: string;
      truncated: boolean;
      truncatedBy: "lines" | "bytes" | null;
      totalLines: number;
      outputLines: number;
      totalBytes: number;
      outputBytes: number;
      logPath?: string;
      logError?: string;
      wallTimeSeconds: number;
    }
  | {
      kind: "backgrounded";
      task: BgTaskSummary;
      partialOutput: string;
    };

export interface RunOptions {
  /** Shell command text to execute. */
  command: string;
  /** Display command (defaults to `command`; differs when a shell prefix was prepended). */
  displayCommand?: string;
  cwd: string;
  env?: NodeJS.ProcessEnv;
  timeout?: number;
  signal?: AbortSignal;
  onData?: (chunk: Buffer) => void;
  excludeFromContext?: boolean;
}

export interface BgBashManagerOptions {
  onComplete?: (done: BgTaskCompletion) => void;
  onStateChange?: () => void;
  resolveShell?: () => ShellSpawnSpec;
  maxLines?: number;
  maxBytes?: number;
}

export class TimeoutError extends Error {
  readonly timeoutSeconds: number;
  readonly partialOutput: string;
  readonly logPath?: string;

  constructor(timeoutSeconds: number, partialOutput: string, logPath?: string) {
    super(`Command timed out after ${timeoutSeconds} seconds`);
    this.name = "TimeoutError";
    this.timeoutSeconds = timeoutSeconds;
    this.partialOutput = partialOutput;
    this.logPath = logPath;
  }
}

export class AbortCommandError extends Error {
  readonly partialOutput: string;
  readonly logPath?: string;

  constructor(partialOutput: string, logPath?: string) {
    super("Command aborted");
    this.name = "AbortCommandError";
    this.partialOutput = partialOutput;
    this.logPath = logPath;
  }
}

export function resolveTimeoutMs(timeout: number | undefined): number | undefined {
  if (timeout === undefined) return undefined;
  if (!Number.isFinite(timeout) || timeout <= 0) {
    throw new Error("Invalid timeout: must be a finite positive number of seconds");
  }
  const ms = timeout * 1000;
  if (ms > MAX_TIMEOUT_MS) {
    throw new Error(`Invalid timeout: maximum is ${MAX_TIMEOUT_MS / 1000} seconds`);
  }
  return ms;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function killProcessTree(pid: number): void {
  if (!Number.isInteger(pid) || pid <= 0) return;
  if (process.platform === "win32") {
    try {
      spawn("taskkill", ["/F", "/T", "/PID", String(pid)], {
        stdio: "ignore",
        windowsHide: true,
      });
    } catch {
      // Ignore if already exited.
    }
    return;
  }

  const sendSignal = (sig: NodeJS.Signals) => {
    try {
      process.kill(-pid, sig);
    } catch {
      try {
        process.kill(pid, sig);
      } catch {
        // Process already exited.
      }
    }
  };

  sendSignal("SIGTERM");
  const escalation = setTimeout(() => sendSignal("SIGKILL"), KILL_ESCALATION_MS);
  escalation.unref?.();
}

/**
 * Bounded rolling UTF-8 tail buffer with optional on-disk log persistence.
 *
 * Keeps memory bounded for long-running background commands while preserving full output
 * in a temp log file whenever persistence is enabled (immediately for background tasks,
 * or lazily on truncation for foreground tasks).
 */
export class OutputBuffer {
  private readonly maxLines: number;
  private readonly maxBytes: number;
  private readonly maxRollingBytes: number;
  private readonly decoder = new TextDecoder("utf-8");
  private rawChunks: Buffer[] = [];
  private tailText = "";
  private tailBytes = 0;
  private totalBytes = 0;
  private completedLines = 0;
  private hasOpenLine = false;
  private finished = false;
  private versionCount = 0;
  private stream: WriteStream | undefined;
  private logPathValue: string | undefined;
  private logErrorValue: string | undefined;

  constructor(maxLines = DEFAULT_MAX_LINES, maxBytes = DEFAULT_MAX_BYTES) {
    this.maxLines = maxLines;
    this.maxBytes = maxBytes;
    this.maxRollingBytes = Math.max(maxBytes * 2, 1024);
  }

  get version(): number {
    return this.versionCount;
  }

  getStats(): { totalLines: number; totalBytes: number } {
    return { totalLines: this.totalLines(), totalBytes: this.totalBytes };
  }

  lastNonEmptyLine(): string {
    if (!this.tailText) return "";
    const window = this.tailText.length > 8192 ? this.tailText.slice(-8192) : this.tailText;
    const lines = window.split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      let line = lines[i]!;
      if (line.includes("\r")) {
        const parts = line.split("\r");
        line = "";
        for (let j = parts.length - 1; j >= 0; j--) {
          const cleaned = stripAnsiForPreview(parts[j]!).trim();
          if (cleaned) {
            line = cleaned;
            break;
          }
        }
      } else {
        line = stripAnsiForPreview(line).trim();
      }
      if (line) return line;
    }
    return "";
  }

  get logPath(): string | undefined {
    return this.logPathValue;
  }

  get logError(): string | undefined {
    return this.logErrorValue;
  }

  ensureLogFile(prefix = "pi-bg-bash"): string {
    if (this.logPathValue) return this.logPathValue;
    const path = join(tmpdir(), `${prefix}-${randomBytes(6).toString("hex")}.log`);
    this.logPathValue = path;
    try {
      const stream = createWriteStream(path, { flags: "w" });
      stream.on("error", (err) => {
        this.logErrorValue = err.message;
        this.stream = undefined;
      });
      this.stream = stream;
      for (const chunk of this.rawChunks) {
        stream.write(chunk);
      }
      this.rawChunks = [];
    } catch (err) {
      this.logErrorValue = err instanceof Error ? err.message : String(err);
      this.stream = undefined;
    }
    return path;
  }

  append(data: Buffer): void {
    if (this.finished || data.length === 0) return;
    const decoded = this.decoder.decode(data, { stream: true });
    this.appendText(decoded);

    if (this.stream) {
      this.stream.write(data);
    } else if (!this.logErrorValue) {
      if (this.totalLines() > this.maxLines || this.totalBytes > this.maxBytes) {
        this.ensureLogFile("pi-bash");
        const activeStream = this.stream as WriteStream | undefined;
        activeStream?.write(data);
      } else {
        this.rawChunks.push(data);
      }
    }
  }

  finish(): void {
    if (this.finished) return;
    this.finished = true;
    const rest = this.decoder.decode();
    if (rest) this.appendText(rest);
  }

  async close(): Promise<void> {
    const stream = this.stream;
    if (!stream) return;
    this.stream = undefined;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      stream.once("close", finish);
      stream.once("finish", finish);
      stream.once("error", (err) => {
        this.logErrorValue = err.message;
        finish();
      });
      try {
        stream.end();
      } catch (err) {
        this.logErrorValue = err instanceof Error ? err.message : String(err);
        finish();
      }
    });
  }

  tail(): OutputTail {
    const totalLines = this.totalLines();
    const text = this.tailText;
    if (!text) {
      return {
        content: "",
        truncated: false,
        truncatedBy: null,
        totalLines: 0,
        outputLines: 0,
        totalBytes: 0,
        outputBytes: 0,
      };
    }

    const hasTrailingNewline = text.endsWith("\n");
    const body = hasTrailingNewline ? text.slice(0, -1) : text;
    const lines = body.split("\n");
    const trailingBytes = hasTrailingNewline ? 1 : 0;
    const kept: string[] = [];
    let keptBytes = trailingBytes;
    let truncatedBy: "lines" | "bytes" | null = null;

    for (let i = lines.length - 1; i >= 0 && kept.length < this.maxLines; i--) {
      const line = lines[i]!;
      const lineBytes = Buffer.byteLength(line, "utf8") + (kept.length > 0 ? 1 : 0);
      if (keptBytes + lineBytes > this.maxBytes) {
        if (kept.length === 0) {
          kept.unshift(sliceUtf8Tail(line, Math.max(0, this.maxBytes - trailingBytes)));
          keptBytes = Buffer.byteLength(kept[0]!, "utf8") + trailingBytes;
        }
        truncatedBy = "bytes";
        break;
      }
      kept.unshift(line);
      keptBytes += lineBytes;
    }

    const content = kept.join("\n") + (hasTrailingNewline ? "\n" : "");
    const outputBytes = Buffer.byteLength(content, "utf8");
    const truncated =
      truncatedBy !== null || totalLines > kept.length || this.totalBytes > outputBytes;
    if (truncated && truncatedBy === null) {
      truncatedBy = totalLines > this.maxLines ? "lines" : "bytes";
    }

    return {
      content,
      truncated,
      truncatedBy: truncated ? truncatedBy : null,
      totalLines,
      outputLines: kept.length,
      totalBytes: this.totalBytes,
      outputBytes,
    };
  }

  private totalLines(): number {
    return this.completedLines + (this.hasOpenLine ? 1 : 0);
  }

  private appendText(text: string): void {
    if (!text) return;
    this.versionCount++;
    const bytes = Buffer.byteLength(text, "utf8");
    this.totalBytes += bytes;

    let pos = 0;
    while (pos < text.length) {
      const nl = text.indexOf("\n", pos);
      if (nl === -1) {
        this.hasOpenLine = true;
        break;
      }
      this.completedLines++;
      this.hasOpenLine = false;
      pos = nl + 1;
    }

    this.tailText += text;
    this.tailBytes += bytes;
    if (this.tailBytes > this.maxRollingBytes) {
      this.trimRollingTail();
    }
  }

  private trimRollingTail(): void {
    const trimmed = sliceUtf8Tail(this.tailText, this.maxRollingBytes);
    const firstNewline = trimmed.indexOf("\n");
    this.tailText =
      firstNewline !== -1 && firstNewline + 1 < trimmed.length
        ? trimmed.slice(firstNewline + 1)
        : trimmed;
    this.tailBytes = Buffer.byteLength(this.tailText, "utf8");
  }
}

function stripAnsiForPreview(str: string): string {
  return str
    // OSC sequences (BEL or ST terminated)
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    // CSI sequences
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    // Other 2-byte ESC sequences
    .replace(/\x1b[@-Z\\-_]/g, "")
    // Remaining C0 control chars except tab
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .replace(/\t/g, "  ");
}

function sliceUtf8Tail(str: string, maxBytes: number): string {
  const buf = Buffer.from(str, "utf8");
  if (buf.length <= maxBytes) return str;
  let start = buf.length - maxBytes;
  // Advance past UTF-8 continuation bytes (10xxxxxx) so we never split a codepoint.
  while (start < buf.length && (buf[start]! & 0xc0) === 0x80) start++;
  return buf.subarray(start).toString("utf8");
}

function defaultResolveShell(): ShellSpawnSpec {
  // Rely on PATH ("bash") rather than "/bin/bash", which does not exist on NixOS.
  return { shell: "bash", args: ["-c"] };
}

interface ActiveRun {
  id: string | undefined;
  command: string;
  cwd: string;
  child: ChildProcess;
  buffer: OutputBuffer;
  startedAt: number;
  endedAt: number | undefined;
  state: "foreground" | "background" | "finished";
  status: BgTaskStatus;
  exitCode: number | null;
  error: string | undefined;
  excludeFromContext: boolean;
  suppressNotification: boolean;
  timedOut: boolean;
  timeoutHandle: NodeJS.Timeout | undefined;
  onData: ((chunk: Buffer) => void) | undefined;
  detachForegroundSignal: (() => void) | undefined;
  resolveForegroundBackgrounded: ((task: BgTaskSummary, partialOutput: string) => void) | undefined;
}

export class BgBashManager {
  private readonly onComplete?: (done: BgTaskCompletion) => void;
  private readonly onStateChange?: () => void;
  private readonly resolveShell: () => ShellSpawnSpec;
  private readonly maxLines: number;
  private readonly maxBytes: number;
  private nextId = 1;
  private closed = false;
  private readonly foregroundRuns: ActiveRun[] = [];
  private readonly tasks = new Map<string, ActiveRun>();
  private readonly listeners = new Set<(event: BgTaskEvent) => void>();

  constructor(options: BgBashManagerOptions = {}) {
    this.onComplete = options.onComplete;
    this.onStateChange = options.onStateChange;
    this.resolveShell = options.resolveShell ?? defaultResolveShell;
    this.maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  }

  subscribe(listener: (event: BgTaskEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: BgTaskEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber errors from process lifecycle.
      }
    }
  }

  private notifyStateChange(id?: string): void {
    this.onStateChange?.();
    this.emit({ type: "change", id });
  }

  hasForeground(): boolean {
    return this.foregroundRuns.some((r) => r.state === "foreground");
  }

  runningBackgroundCount(): number {
    let count = 0;
    for (const task of this.tasks.values()) {
      if (task.status === "running") count++;
    }
    return count;
  }

  list(): BgTaskSummary[] {
    return [...this.tasks.values()].map((t) => this.toSummary(t));
  }

  getSummary(id: string): BgTaskSummary | undefined {
    const task = this.tasks.get(id);
    return task ? this.toSummary(task) : undefined;
  }

  getStatus(id: string): { summary: BgTaskSummary; tail: OutputTail; version: number } | undefined {
    const task = this.tasks.get(id);
    if (!task) return undefined;
    return { summary: this.toSummary(task), tail: task.buffer.tail(), version: task.buffer.version };
  }

  /** Move the most recently started foreground bash command to the background. */
  backgroundCurrent(): BgTaskSummary | undefined {
    for (let i = this.foregroundRuns.length - 1; i >= 0; i--) {
      const run = this.foregroundRuns[i]!;
      if (run.state !== "foreground") continue;
      this.foregroundRuns.splice(i, 1);

      const id = `bg-${this.nextId++}`;
      run.id = id;
      run.state = "background";
      run.onData = undefined;
      run.detachForegroundSignal?.();
      run.detachForegroundSignal = undefined;
      run.buffer.ensureLogFile(`pi-${id}`);
      this.tasks.set(id, run);

      const summary = this.toSummary(run);
      const partialOutput = run.buffer.tail().content;
      const resolveBg = run.resolveForegroundBackgrounded;
      run.resolveForegroundBackgrounded = undefined;
      resolveBg?.(summary, partialOutput);

      this.notifyStateChange(id);
      return summary;
    }
    return undefined;
  }

  kill(id: string, suppressNotification = true): boolean {
    const task = this.tasks.get(id);
    if (!task || task.status !== "running") return false;
    task.suppressNotification = suppressNotification;
    task.status = "killed";
    task.endedAt = Date.now();
    if (task.timeoutHandle) {
      clearTimeout(task.timeoutHandle);
      task.timeoutHandle = undefined;
    }
    if (task.child.pid) {
      killProcessTree(task.child.pid);
    }
    this.notifyStateChange(id);
    return true;
  }

  killAll(suppressNotification = true): number {
    let killed = 0;
    for (const [id, task] of this.tasks) {
      if (task.status === "running" && this.kill(id, suppressNotification)) {
        killed++;
      }
    }
    return killed;
  }

  shutdown(): void {
    this.closed = true;
    for (const run of [...this.foregroundRuns]) {
      run.suppressNotification = true;
      if (run.timeoutHandle) clearTimeout(run.timeoutHandle);
      if (run.child.pid) killProcessTree(run.child.pid);
    }
    this.foregroundRuns.length = 0;
    this.killAll(true);
  }

  async startBackground(options: RunOptions): Promise<BgTaskSummary> {
    const timeoutMs = resolveTimeoutMs(options.timeout);
    await ensureCwdExists(options.cwd);

    const id = `bg-${this.nextId++}`;
    const buffer = new OutputBuffer(this.maxLines, this.maxBytes);
    buffer.ensureLogFile(`pi-${id}`);

    const child = this.spawnCommand(options.command, options.cwd, options.env);
    const run: ActiveRun = {
      id,
      command: options.displayCommand ?? options.command,
      cwd: options.cwd,
      child,
      buffer,
      startedAt: Date.now(),
      endedAt: undefined,
      state: "background",
      status: "running",
      exitCode: null,
      error: undefined,
      excludeFromContext: options.excludeFromContext ?? false,
      suppressNotification: false,
      timedOut: false,
      timeoutHandle: undefined,
      onData: undefined,
      detachForegroundSignal: undefined,
      resolveForegroundBackgrounded: undefined,
    };

    this.tasks.set(id, run);
    this.attachProcessLifecycle(run, timeoutMs);
    this.notifyStateChange(id);
    return this.toSummary(run);
  }

  async runForeground(options: RunOptions): Promise<ForegroundOutcome> {
    const timeoutMs = resolveTimeoutMs(options.timeout);
    if (options.signal?.aborted) {
      throw new AbortCommandError("");
    }
    await ensureCwdExists(options.cwd);

    const buffer = new OutputBuffer(this.maxLines, this.maxBytes);
    const child = this.spawnCommand(options.command, options.cwd, options.env);
    const run: ActiveRun = {
      id: undefined,
      command: options.displayCommand ?? options.command,
      cwd: options.cwd,
      child,
      buffer,
      startedAt: Date.now(),
      endedAt: undefined,
      state: "foreground",
      status: "running",
      exitCode: null,
      error: undefined,
      excludeFromContext: options.excludeFromContext ?? false,
      suppressNotification: false,
      timedOut: false,
      timeoutHandle: undefined,
      onData: options.onData,
      detachForegroundSignal: undefined,
      resolveForegroundBackgrounded: undefined,
    };

    this.foregroundRuns.push(run);
    this.notifyStateChange();

    const foregroundPromise = new Promise<ForegroundOutcome>((resolve, reject) => {
      let fgSettled = false;
      const settleResolve = (outcome: ForegroundOutcome) => {
        if (fgSettled) return;
        fgSettled = true;
        resolve(outcome);
      };
      const settleReject = (err: unknown) => {
        if (fgSettled) return;
        fgSettled = true;
        reject(err);
      };

      run.resolveForegroundBackgrounded = (task, partialOutput) => {
        settleResolve({ kind: "backgrounded", task, partialOutput });
      };

      let aborted = false;
      if (options.signal) {
        const onAbort = () => {
          if (run.state !== "foreground") return;
          aborted = true;
          if (run.child.pid) killProcessTree(run.child.pid);
        };
        if (options.signal.aborted) {
          onAbort();
        } else {
          options.signal.addEventListener("abort", onAbort, { once: true });
          run.detachForegroundSignal = () => {
            options.signal?.removeEventListener("abort", onAbort);
          };
        }
      }

      const completionPromise = this.attachProcessLifecycle(run, timeoutMs);
      completionPromise.then(
        ({ exitCode, spawnError }) => {
          if (fgSettled) return;
          const tail = run.buffer.tail();
          const wallTimeSeconds = roundTenths((Date.now() - run.startedAt) / 1000);

          if (spawnError) {
            settleReject(spawnError);
            return;
          }
          if (aborted) {
            settleReject(new AbortCommandError(tail.content, run.buffer.logPath));
            return;
          }
          if (run.timedOut) {
            settleReject(new TimeoutError(options.timeout!, tail.content, run.buffer.logPath));
            return;
          }
          settleResolve({
            kind: "completed",
            exitCode: exitCode ?? 1,
            output: tail.content,
            truncated: tail.truncated,
            truncatedBy: tail.truncatedBy,
            totalLines: tail.totalLines,
            outputLines: tail.outputLines,
            totalBytes: tail.totalBytes,
            outputBytes: tail.outputBytes,
            logPath: run.buffer.logPath,
            logError: run.buffer.logError,
            wallTimeSeconds,
          });
        },
        (err) => settleReject(err),
      );
    });

    return foregroundPromise;
  }

  private spawnCommand(command: string, cwd: string, env?: NodeJS.ProcessEnv): ChildProcess {
    const spec = this.resolveShell();
    const transport = spec.commandTransport ?? "argv";
    const baseEnv = env ?? process.env;
    const spawnEnv =
      transport === "env"
        ? { ...baseEnv, [spec.envCommandVar ?? "PI_BASH_COMMAND"]: command }
        : baseEnv;
    const argv = transport === "argv" ? [...spec.args, command] : spec.args;

    const child = spawn(spec.shell, argv, {
      cwd,
      detached: process.platform !== "win32",
      env: spawnEnv,
      stdio: [transport === "stdin" ? "pipe" : "ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    if (transport === "stdin") {
      child.stdin?.on("error", () => {});
      child.stdin?.end(command);
    }
    return child;
  }

  private attachProcessLifecycle(
    run: ActiveRun,
    timeoutMs: number | undefined,
  ): Promise<{ exitCode: number | null; spawnError?: Error }> {
    const { child, buffer } = run;

    if (timeoutMs !== undefined) {
      run.timeoutHandle = setTimeout(() => {
        if (run.state === "finished") return;
        run.timedOut = true;
        if (child.pid) killProcessTree(child.pid);
      }, timeoutMs);
      run.timeoutHandle.unref?.();
    }

    const onChunk = (chunk: Buffer) => {
      buffer.append(chunk);
      if (run.state === "foreground") {
        run.onData?.(chunk);
      } else if (run.state === "background" && run.id) {
        this.emit({ type: "data", id: run.id, chunk });
      }
    };

    child.stdout?.on("data", onChunk);
    child.stderr?.on("data", onChunk);

    return waitForChildExit(child).then(async ({ exitCode, signalCode, spawnError }) => {
      if (run.timeoutHandle) {
        clearTimeout(run.timeoutHandle);
        run.timeoutHandle = undefined;
      }
      run.detachForegroundSignal?.();
      run.detachForegroundSignal = undefined;

      const wasBackground = run.state === "background";
      run.state = "finished";
      run.endedAt = Date.now();

      const fgIdx = this.foregroundRuns.indexOf(run);
      if (fgIdx !== -1) this.foregroundRuns.splice(fgIdx, 1);

      const resolvedExitCode = spawnError
        ? null
        : (exitCode ??
          (signalCode
            ? 128 + ((osConstants.signals as Record<string, number>)[signalCode] ?? 0)
            : 1));
      run.exitCode = resolvedExitCode;

      if (spawnError) {
        run.status = "error";
        run.error = spawnError.message;
      } else if (run.status === "killed") {
        // Keep killed status set by kill().
      } else if (run.timedOut) {
        run.status = "timed_out";
      } else if (resolvedExitCode === 0) {
        run.status = "completed";
      } else {
        run.status = "failed";
      }

      buffer.finish();
      await buffer.close();
      this.notifyStateChange(run.id);

      if (wasBackground && !run.suppressNotification && !this.closed) {
        const tail = buffer.tail();
        this.onComplete?.({
          ...this.toSummary(run),
          output: tail.content,
          truncated: tail.truncated,
          truncatedBy: tail.truncatedBy,
          totalLines: tail.totalLines,
          outputLines: tail.outputLines,
          totalBytes: tail.totalBytes,
          outputBytes: tail.outputBytes,
          logError: buffer.logError,
          error: run.error,
        });
      }

      return { exitCode: resolvedExitCode, spawnError };
    });
  }

  private toSummary(run: ActiveRun): BgTaskSummary {
    const end = run.endedAt ?? Date.now();
    const stats = run.buffer.getStats();
    return {
      id: run.id ?? "fg",
      command: run.command,
      cwd: run.cwd,
      pid: run.child.pid,
      status: run.status,
      exitCode: run.exitCode,
      startedAt: run.startedAt,
      endedAt: run.endedAt,
      wallTimeSeconds: roundTenths((end - run.startedAt) / 1000),
      logPath: run.buffer.logPath ?? "",
      excludeFromContext: run.excludeFromContext,
      totalLines: stats.totalLines,
      totalBytes: stats.totalBytes,
      lastLine: run.buffer.lastNonEmptyLine(),
    };
  }
}

async function ensureCwdExists(cwd: string): Promise<void> {
  try {
    await fsAccess(cwd, fsConstants.F_OK);
  } catch {
    throw new Error(`Working directory does not exist: ${cwd}\nCannot execute bash commands.`);
  }
}

function roundTenths(seconds: number): number {
  return Math.max(0, Math.round(seconds * 10) / 10);
}

/**
 * Wait for a child process to exit and its stdio pipes to drain, using a short
 * post-exit idle grace so detached grandchildren holding open pipes do not hang forever.
 */
function waitForChildExit(
  child: ChildProcess,
): Promise<{ exitCode: number | null; signalCode: NodeJS.Signals | null; spawnError?: Error }> {
  return new Promise((resolve) => {
    let settled = false;
    let exited = false;
    let exitCode: number | null = null;
    let signalCode: NodeJS.Signals | null = null;
    let graceTimer: NodeJS.Timeout | undefined;
    let stdoutEnded = child.stdout === null;
    let stderrEnded = child.stderr === null;

    const cleanup = () => {
      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = undefined;
      }
      child.removeListener("error", onError);
      child.removeListener("exit", onExit);
      child.removeListener("close", onClose);
      child.stdout?.removeListener("end", onStdoutEnd);
      child.stderr?.removeListener("end", onStderrEnd);
      child.stdout?.removeListener("data", onData);
      child.stderr?.removeListener("data", onData);
    };

    const finalize = (code: number | null, sig: NodeJS.Signals | null, spawnError?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      child.stdout?.destroy();
      child.stderr?.destroy();
      resolve({ exitCode: code, signalCode: sig, spawnError });
    };

    const armGrace = () => {
      if (graceTimer) clearTimeout(graceTimer);
      graceTimer = setTimeout(() => finalize(exitCode, signalCode), EXIT_STDIO_GRACE_MS);
    };

    const maybeFinish = () => {
      if (exited && stdoutEnded && stderrEnded) finalize(exitCode, signalCode);
    };

    const onData = () => {
      if (exited && !settled) armGrace();
    };
    const onStdoutEnd = () => {
      stdoutEnded = true;
      maybeFinish();
    };
    const onStderrEnd = () => {
      stderrEnded = true;
      maybeFinish();
    };
    const onError = (err: Error) => finalize(null, null, err);
    const onExit = (code: number | null, sig: NodeJS.Signals | null) => {
      exited = true;
      exitCode = code;
      signalCode = sig;
      maybeFinish();
      if (!settled) armGrace();
    };
    const onClose = (code: number | null, sig: NodeJS.Signals | null) => {
      finalize(code, sig);
    };

    child.stdout?.once("end", onStdoutEnd);
    child.stderr?.once("end", onStderrEnd);
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("error", onError);
    child.once("exit", onExit);
    child.once("close", onClose);
  });
}
