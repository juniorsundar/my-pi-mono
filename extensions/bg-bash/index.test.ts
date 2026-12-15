import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import bgBashExtension from "./index.js";
import { OutputBuffer } from "./runner.js";

function makeHarness() {
  const handlers: Record<string, Function[]> = {};
  const tools = new Map<string, any>();
  const commands = new Map<string, any>();
  const sendMessage = vi.fn();
  const setStatus = vi.fn();
  const notify = vi.fn();
  let terminalInputHandler: ((data: string) => { consume?: boolean } | undefined) | undefined;

  const pi = {
    on: (event: string, handler: Function) => {
      handlers[event] ??= [];
      handlers[event]!.push(handler);
      return () => {
        const list = handlers[event];
        if (!list) return;
        const idx = list.indexOf(handler);
        if (idx !== -1) list.splice(idx, 1);
      };
    },
    registerTool: (tool: any) => tools.set(tool.name, tool),
    registerCommand: (name: string, cmd: any) => commands.set(name, cmd),
    sendMessage,
    getSettings: () => ({}),
  } as any;

  const ctx = {
    cwd: process.cwd(),
    hasUI: true,
    sessionManager: {
      getSessionId: () => "sess-1",
      getSessionFile: () => undefined,
    },
    ui: {
      theme: { fg: (_color: string, text: string) => text },
      setStatus,
      notify,
      onTerminalInput: vi.fn((fn: (data: string) => { consume?: boolean } | undefined) => {
        terminalInputHandler = fn;
        return () => {
          if (terminalInputHandler === fn) terminalInputHandler = undefined;
        };
      }),
    },
  } as any;

  bgBashExtension(pi, {
    resolveShell: () => ({ shell: "bash", args: ["-c"] }),
    matchKey: (data, keyId) => keyId === "ctrl+b" && data === "\x02",
  });

  // Trigger session_start to wire terminal input listener and status.
  for (const h of handlers.session_start ?? []) {
    h({}, ctx);
  }

  return {
    pi,
    ctx,
    handlers,
    tools,
    commands,
    sendMessage,
    setStatus,
    notify,
    pressKey: (data: string) => terminalInputHandler?.(data),
    shutdown: () => {
      for (const h of handlers.session_shutdown ?? []) h({}, ctx);
    },
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

describe("bg-bash extension", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()!();
  });

  it("runs foreground bash commands normally and reports non-zero exits", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());
    const bash = h.tools.get("bash");

    const ok = await bash.execute("tc-1", { command: "echo hello" }, undefined, undefined, h.ctx);
    expect(ok.isError).toBeUndefined();
    expect(ok.content[0].text.trim()).toBe("hello");
    expect(ok.structuredContent).toMatchObject({ exit_code: 0 });

    const fail = await bash.execute("tc-2", { command: "echo oops >&2; exit 3" }, undefined, undefined, h.ctx);
    expect(fail.isError).toBe(true);
    expect(fail.content[0].text).toContain("oops");
    expect(fail.content[0].text).toContain("Command exited with code 3");
    expect(fail.structuredContent).toMatchObject({ exit_code: 3 });
  });

  it("does not consume Ctrl+B when no bash command is running or during UI prompts", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());

    expect(h.pressKey("\x02")).toBeUndefined();

    // Even when a foreground bash is running, UI prompts keep Ctrl+B untouched.
    const bash = h.tools.get("bash");
    const runPromise = bash.execute("tc-prompt", { command: "sleep 0.2 && echo done" }, undefined, undefined, h.ctx);
    await waitFor(() => h.setStatus.mock.calls.some((c) => String(c[1]).includes("ctrl+b to bg")));

    for (const fn of h.handlers.ui_prompt_start ?? []) fn({}, h.ctx);
    expect(h.pressKey("\x02")).toBeUndefined();
    for (const fn of h.handlers.ui_prompt_end ?? []) fn({}, h.ctx);

    const res = await runPromise;
    expect(res.content[0].text.trim()).toBe("done");
  });

  it("moves a running foreground bash command to the background on Ctrl+B and feeds completion back", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());
    const bash = h.tools.get("bash");
    const ac = new AbortController();

    const fgPromise = bash.execute(
      "tc-bg",
      { command: "echo started; sleep 0.25; echo finished" },
      ac.signal,
      undefined,
      h.ctx,
    );

    await waitFor(() => h.setStatus.mock.calls.some((c) => String(c[1]).includes("ctrl+b to bg")));
    // Small pause so "started" flushes before backgrounding.
    await new Promise((r) => setTimeout(r, 60));

    const keyResult = h.pressKey("\x02");
    expect(keyResult).toEqual({ consume: true });

    const fgResult = await fgPromise;
    expect(fgResult.isError).toBeUndefined();
    expect(fgResult.content[0].text).toContain("Moved to background as task bg-1");
    expect(fgResult.structuredContent.background_task_id).toBe("bg-1");

    // Aborting the foreground signal after backgrounding must NOT kill the backgrounded process.
    ac.abort();

    await waitFor(() => h.sendMessage.mock.calls.length === 1);
    const [msg, opts] = h.sendMessage.mock.calls[0]!;
    expect(msg.customType).toBe("bg-bash");
    expect(msg.display).toBe(true);
    expect(msg.content).toContain("Background bash task bg-1 finished (exit 0");
    expect(msg.content).toContain("started");
    expect(msg.content).toContain("finished");
    expect(opts).toEqual({ triggerTurn: true, deliverAs: "followUp" });

    const logContent = readFileSync(msg.details.logPath, "utf8");
    expect(logContent).toContain("started");
    expect(logContent).toContain("finished");
  });

  it("lets the agent start background bash commands directly with background: true", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());
    const bash = h.tools.get("bash");

    const started = await bash.execute(
      "tc-agent-bg",
      { command: "sleep 0.1; echo async-ok", background: true },
      undefined,
      undefined,
      h.ctx,
    );

    expect(started.content[0].text).toContain("Started background bash task bg-1");
    expect(started.structuredContent.background_task_id).toBe("bg-1");

    await waitFor(() => h.sendMessage.mock.calls.length === 1);
    const [msg, opts] = h.sendMessage.mock.calls[0]!;
    expect(msg.content).toContain("Background bash task bg-1 finished (exit 0");
    expect(msg.content).toContain("async-ok");
    expect(opts).toEqual({ triggerTurn: true, deliverAs: "followUp" });
  });

  it("supports bg_bash list, status, and kill without sending a completion message for killed tasks", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());
    const bash = h.tools.get("bash");
    const bgBash = h.tools.get("bg_bash");

    await bash.execute("tc-long", { command: "echo alive; sleep 10", background: true }, undefined, undefined, h.ctx);
    await new Promise((r) => setTimeout(r, 80));

    const listed = await bgBash.execute("tc-list", { action: "list" }, undefined, undefined, h.ctx);
    expect(listed.content[0].text).toContain("bg-1");
    expect(listed.content[0].text).toContain("running");

    const status = await bgBash.execute("tc-status", { action: "status", id: "bg-1" }, undefined, undefined, h.ctx);
    expect(status.content[0].text).toContain("Status: running");
    expect(status.content[0].text).toContain("alive");

    const killed = await bgBash.execute("tc-kill", { action: "kill", id: "bg-1" }, undefined, undefined, h.ctx);
    expect(killed.content[0].text).toContain("Killed background task bg-1");

    await new Promise((r) => setTimeout(r, 150));
    expect(h.sendMessage).not.toHaveBeenCalled();
  });

  it("backgrounds user_bash !! commands without leaking completion into LLM context", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());

    const userBashHandler = h.handlers.user_bash![0]!;
    const { operations } = userBashHandler(
      { type: "user_bash", command: "sleep 0.15; echo secret", excludeFromContext: true, cwd: h.ctx.cwd },
      h.ctx,
    );

    let streamed = "";
    const execPromise = operations.exec("sleep 0.15; echo secret", h.ctx.cwd, {
      onData: (chunk: Buffer) => {
        streamed += chunk.toString("utf8");
      },
    });

    await waitFor(() => h.setStatus.mock.calls.some((c) => String(c[1]).includes("ctrl+b to bg")));
    expect(h.pressKey("\x02")).toEqual({ consume: true });

    const res = await execPromise;
    expect(res).toEqual({ exitCode: 0 });
    expect(streamed).toContain("Moved to background as bg-1");

    await waitFor(() =>
      h.notify.mock.calls.some((c) => String(c[0]).includes("Background !! task bg-1 finished")),
    );
    expect(h.sendMessage).not.toHaveBeenCalled();
  });

  it("detaches the running foreground bash command via /bg detach (for RPC mode)", async () => {
    const h = makeHarness();
    cleanups.push(() => h.shutdown());
    const bgCmd = h.commands.get("bg");
    const bash = h.tools.get("bash");

    // Idle: notifies that nothing is running.
    await bgCmd.handler("detach", h.ctx);
    expect(h.notify).toHaveBeenCalledWith("No foreground bash command is currently running.", "info");

    const fgPromise = bash.execute(
      "tc-detach",
      { command: "echo before; sleep 0.2; echo after" },
      undefined,
      undefined,
      { ...h.ctx, mode: "rpc" },
    );

    await waitFor(() => h.setStatus.mock.calls.some((c) => String(c[1]).includes("/bg detach")));

    await bgCmd.handler("detach", { ...h.ctx, mode: "rpc" });

    const fgResult = await fgPromise;
    expect(fgResult.content[0].text).toContain("Moved to background as task bg-1");
    expect(fgResult.structuredContent.background_task_id).toBe("bg-1");

    await waitFor(() => h.sendMessage.mock.calls.length === 1);
    const [msg, opts] = h.sendMessage.mock.calls[0]!;
    expect(msg.content).toContain("Background bash task bg-1 finished (exit 0");
    expect(msg.content).toContain("after");
    expect(opts).toEqual({ triggerTurn: true, deliverAs: "followUp" });
  });

  it("truncates large output tails while keeping exact line counts", () => {
    const buf = new OutputBuffer(5, 1024);
    buf.append(Buffer.from("1\n2\n3\n4\n5\n6\n7\n", "utf8"));
    buf.finish();
    const tail = buf.tail();
    expect(tail.truncated).toBe(true);
    expect(tail.truncatedBy).toBe("lines");
    expect(tail.totalLines).toBe(7);
    expect(tail.outputLines).toBe(5);
    expect(tail.content).toBe("3\n4\n5\n6\n7\n");
  });
});
