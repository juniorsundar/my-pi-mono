import { afterEach, describe, expect, it, vi } from "vitest";
import { stripTerminalSequences } from "@earendil-works/pi-tui";
import bgBashExtension, { renderCompletionCard } from "./index.js";
import { BgBashManager, OutputBuffer, type BgTaskCompletion } from "./runner.js";
import {
  BgBashViewer,
  formatElapsedCompact,
  getViewerOverlayOptions,
  sanitizeOutputLines,
} from "./viewer.js";
import { BgBashFleet, BgBashWidget, FLEET_KEY, WIDGET_KEY, type BgBashUICtx } from "./widgets.js";

const plainTheme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
};

function makeFakeTui(mode: "regular" | "fullscreen" = "regular", columns = 100, rows = 24) {
  return {
    mode,
    terminal: { columns, rows },
    requestRender: vi.fn(),
    focusedComponent: { getText: () => "", setText: () => {} },
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("bg-bash UI & live streaming", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()!();
  });

  it("extracts clean lastNonEmptyLine and preserves SGR colors while sanitizing output", () => {
    const buf = new OutputBuffer();
    buf.append(Buffer.from("\x1b[32mhello\x1b[0m\nloading 10%\rloading 100%\n\n", "utf8"));
    expect(buf.lastNonEmptyLine()).toBe("loading 100%");
    expect(buf.getStats().totalLines).toBe(3);

    const sanitized = sanitizeOutputLines(
      "\x1b]0;title\x07\x1b[2J\x1b[32mPASS\x1b[0m test\r\nstep 1\rstep 2\n",
    );
    expect(sanitized).toEqual(["\x1b[32mPASS\x1b[0m test", "step 2"]);
  });

  it("formats compact elapsed durations", () => {
    expect(formatElapsedCompact(0)).toBe("0s");
    expect(formatElapsedCompact(12_400)).toBe("12s");
    expect(formatElapsedCompact(137_000)).toBe("2m 17s");
    expect(formatElapsedCompact(3_720_000)).toBe("1h 2m");
  });

  it("emits live data and change events from BgBashManager.subscribe", async () => {
    const manager = new BgBashManager({ resolveShell: () => ({ shell: "bash", args: ["-c"] }) });
    cleanups.push(() => manager.shutdown());

    const events: Array<{ type: string; id?: string; text?: string }> = [];
    const unsub = manager.subscribe((e) => {
      events.push(
        e.type === "data"
          ? { type: "data", id: e.id, text: e.chunk.toString("utf8") }
          : { type: "change", id: e.id },
      );
    });
    cleanups.push(unsub);

    const task = await manager.startBackground({
      command: "echo line-one; sleep 0.05; echo line-two",
      cwd: process.cwd(),
    });

    await waitFor(() => manager.getSummary(task.id)?.status === "completed");
    const combined = events
      .filter((e) => e.type === "data" && e.id === task.id)
      .map((e) => e.text)
      .join("");
    expect(combined).toContain("line-one");
    expect(combined).toContain("line-two");
    expect(manager.getSummary(task.id)?.lastLine).toBe("line-two");
  });

  it("renders above-editor BgBashWidget with spinner, stats, and latest printed line", async () => {
    const manager = new BgBashManager({ resolveShell: () => ({ shell: "bash", args: ["-c"] }) });
    cleanups.push(() => manager.shutdown());

    const widgets = new Map<string, { factory: any; options: any }>();
    const tui = makeFakeTui("fullscreen", 100, 30);
    const ui: BgBashUICtx = {
      setWidget: vi.fn((key, factory, options) => {
        if (factory === undefined) widgets.delete(key);
        else widgets.set(key, { factory, options });
      }),
      notify: vi.fn(),
    };

    const widget = new BgBashWidget(manager);
    cleanups.push(() => widget.dispose());
    widget.setUICtx(ui);

    const task = await manager.startBackground({
      command: "echo compiling module A; sleep 5",
      cwd: process.cwd(),
    });

    await waitFor(() => manager.getSummary(task.id)?.lastLine === "compiling module A");
    expect(widgets.has(WIDGET_KEY)).toBe(true);
    expect(widgets.get(WIDGET_KEY)?.options).toEqual({ placement: "aboveEditor" });

    const component = widgets.get(WIDGET_KEY)!.factory(tui, plainTheme);
    const rendered = component.render(100).map(stripTerminalSequences).join("\n");
    expect(rendered).toContain("● Background bash");
    expect(rendered).toContain("bg-1");
    expect(rendered).toContain("compiling module A");
    expect(rendered).toContain("⎿  compiling module A");

    manager.kill(task.id, true);
    await waitFor(() => manager.getSummary(task.id)?.status === "killed");
    const afterKill = component.render(100).map(stripTerminalSequences).join("\n");
    expect(afterKill).toContain("■");
    expect(afterKill).toContain("killed");
  });

  it("navigates below-editor BgBashFleet with keyboard and mouse, opens viewer, and kills on double-x", async () => {
    const manager = new BgBashManager({ resolveShell: () => ({ shell: "bash", args: ["-c"] }) });
    cleanups.push(() => manager.shutdown());

    const widgets = new Map<string, { component: any; options: any }>();
    const tui = makeFakeTui("fullscreen", 100, 30);
    let editorText = "";
    let closeActiveOverlay: (() => void) | undefined;
    const customCalls: any[] = [];
    const notify = vi.fn();

    const ui: BgBashUICtx = {
      setWidget: vi.fn((key, factory, options) => {
        if (factory === undefined) {
          widgets.delete(key);
        } else {
          widgets.set(key, { component: factory(tui, plainTheme), options });
        }
      }),
      getEditorText: () => editorText,
      notify,
      custom: vi.fn((factory, opts) => {
        return new Promise<any>((resolve) => {
          closeActiveOverlay = () => resolve(undefined);
          const comp = factory(tui, plainTheme, undefined, (res) => {
            closeActiveOverlay = undefined;
            resolve(res);
          });
          customCalls.push({ comp, opts });
        });
      }),
    };

    const fleet = new BgBashFleet(manager);
    cleanups.push(() => fleet.dispose());
    fleet.setUICtx(ui);

    const task = await manager.startBackground({
      command: "echo running-job; sleep 5",
      cwd: process.cwd(),
    });
    await waitFor(() => manager.getSummary(task.id)?.lastLine === "running-job");

    expect(widgets.has(FLEET_KEY)).toBe(true);
    expect(widgets.get(FLEET_KEY)?.options).toEqual({ placement: "belowEditor" });

    // Non-empty editor does NOT activate on down arrow.
    editorText = "typing";
    expect(fleet.handleKey("\x1b[B")).toBeUndefined();
    expect(fleet.isActive()).toBe(false);

    // Empty editor activates on down arrow and selects first bg task (bg-1).
    editorText = "";
    expect(fleet.handleKey("\x1b[B")).toEqual({ consume: true });
    expect(fleet.isActive()).toBe(true);

    const activeLines = widgets.get(FLEET_KEY)!.component.render(100).map(stripTerminalSequences);
    expect(activeLines.some((l: string) => l.includes("● main"))).toBe(true);
    expect(activeLines.some((l: string) => l.includes("❯") && l.includes("bg-1"))).toBe(true);

    // Enter opens BgBashViewer overlay.
    expect(fleet.handleKey("\r")).toEqual({ consume: true });
    expect(customCalls.length).toBe(1);
    expect(customCalls[0].opts.overlay).toBe(true);
    expect(fleet.isViewerOpen()).toBe(true);

    // Keys while viewer is open are not intercepted by FleetList.
    expect(fleet.handleKey("\x1b[B")).toBeUndefined();

    // Closing viewer returns focus to fleet.
    closeActiveOverlay?.();
    await new Promise((r) => setTimeout(r, 10));
    expect(fleet.isViewerOpen()).toBe(false);

    // Mouse hover + click on bg-1 row opens viewer again.
    const rowIdx = activeLines.findIndex((l: string) => l.includes("bg-1"));
    expect(rowIdx).toBeGreaterThan(0);
    const fleetComp = widgets.get(FLEET_KEY)!.component;
    expect(fleetComp.handleMouse({ type: "move", x: 5, y: rowIdx })).toEqual({
      handled: true,
      render: true,
    });
    expect(fleetComp.handleMouse({ type: "press", button: "left", x: 5, y: rowIdx })).toEqual({
      handled: true,
    });
    expect(fleetComp.handleMouse({ type: "click", button: "left", x: 5, y: rowIdx })).toEqual({
      handled: true,
    });
    expect(customCalls.length).toBe(2);

    closeActiveOverlay?.();
    await new Promise((r) => setTimeout(r, 10));

    // Two-press 'x' kills the selected running task.
    expect(fleet.handleKey("x")).toEqual({ consume: true });
    expect(manager.getSummary(task.id)?.status).toBe("running");
    expect(fleet.handleKey("x")).toEqual({ consume: true });
    expect(manager.getSummary(task.id)?.status).toBe("killed");
    expect(notify).toHaveBeenCalledWith("Killed background task bg-1.", "info");
  });

  it("streams live output in BgBashViewer, pauses/resumes follow, and supports double-x kill", async () => {
    const manager = new BgBashManager({ resolveShell: () => ({ shell: "bash", args: ["-c"] }) });
    cleanups.push(() => manager.shutdown());

    const task = await manager.startBackground({
      command: "for i in $(seq 1 30); do echo line-$i; done; sleep 5",
      cwd: process.cwd(),
    });
    await waitFor(() => (manager.getSummary(task.id)?.totalLines ?? 0) >= 30);

    const tui = makeFakeTui("fullscreen", 100, 14);
    const done = vi.fn();
    const onKill = vi.fn((id: string) => manager.kill(id, true));

    const viewer = new BgBashViewer(tui as any, manager, task.id, plainTheme, done, {
      scrollbarMode: "auto",
      onKill,
    });
    cleanups.push(() => viewer.dispose());

    expect(getViewerOverlayOptions(tui)).toEqual({
      anchor: "top-left",
      width: "100%",
      maxHeight: "100%",
      margin: 0,
    });
    expect(getViewerOverlayOptions({ mode: "regular" })).toEqual({
      anchor: "center",
      width: "90%",
      maxHeight: "70%",
    });

    const initialRender = viewer.render(100).map(stripTerminalSequences).join("\n");
    expect(initialRender).toContain("bg-1");
    expect(initialRender).toContain("line-30");
    expect(initialRender).toContain("running…");
    expect(initialRender).toContain("following");

    // Scroll up pauses follow and shows jump-to-latest divider.
    viewer.handleInput("\x1b[5~"); // PageUp
    const scrolledRender = viewer.render(100).map(stripTerminalSequences).join("\n");
    expect(scrolledRender).toContain("paused");
    expect(scrolledRender).toContain("Jump to latest output");

    // End resumes following.
    viewer.handleInput("\x1b[F"); // End
    const resumedRender = viewer.render(100).map(stripTerminalSequences).join("\n");
    expect(resumedRender).toContain("following");

    // Two-press 'x' kills the process while keeping the viewer open with killed banner.
    viewer.handleInput("x");
    const armedRender = viewer.render(100).map(stripTerminalSequences).join("\n");
    expect(armedRender).toContain("x again to KILL");
    expect(onKill).not.toHaveBeenCalled();

    viewer.handleInput("x");
    expect(onKill).toHaveBeenCalledWith("bg-1");
    const killedRender = viewer.render(100).map(stripTerminalSequences).join("\n");
    expect(killedRender).toContain("■ Killed");

    // Escape closes viewer.
    viewer.handleInput("\x1b");
    expect(done).toHaveBeenCalledWith(undefined);
  });

  it("renders collapsed and expanded completion cards and wires /bg picker & /bg view", async () => {
    const done: BgTaskCompletion = {
      id: "bg-1",
      command: "npm test",
      cwd: "/tmp",
      pid: 1234,
      status: "completed",
      exitCode: 0,
      startedAt: 1000,
      endedAt: 2200,
      wallTimeSeconds: 1.2,
      logPath: "/tmp/pi-bg-1.log",
      excludeFromContext: false,
      totalLines: 3,
      totalBytes: 30,
      lastLine: "All 3 passed",
      output: "Test 1\nTest 2\nAll 3 passed\n",
      truncated: false,
      truncatedBy: null,
      outputLines: 3,
      outputBytes: 30,
    };

    const collapsed = renderCompletionCard(done, false, plainTheme);
    expect(collapsed).toContain("✓ bg-1  npm test · exit 0 · 1.2s");
    expect(collapsed).toContain("⎿  All 3 passed");
    expect(collapsed).toContain("log: /tmp/pi-bg-1.log");
    expect(collapsed).not.toContain("Test 1");

    const expanded = renderCompletionCard(done, true, plainTheme);
    expect(expanded).toContain("Test 1");
    expect(expanded).toContain("Test 2");
    expect(expanded).toContain("All 3 passed");

    // Verify /bg and /bg view open the viewer overlay through ctx.ui.custom.
    const handlers: Record<string, Function[]> = {};
    const tools = new Map<string, any>();
    const commands = new Map<string, any>();
    const renderers = new Map<string, Function>();
    const pi = {
      on: (ev: string, fn: Function) => {
        handlers[ev] ??= [];
        handlers[ev]!.push(fn);
      },
      registerTool: (t: any) => tools.set(t.name, t),
      registerCommand: (n: string, c: any) => commands.set(n, c),
      registerMessageRenderer: (t: string, fn: Function) => renderers.set(t, fn),
      sendMessage: vi.fn(),
      getSettings: () => ({ fullscreenScrollbar: "auto" }),
    } as any;

    const tui = makeFakeTui("fullscreen", 100, 24);
    const custom = vi.fn(async (factory: any) => {
      let resolved = false;
      const comp = factory(tui, plainTheme, undefined, () => {
        resolved = true;
      });
      // Render once to ensure no runtime error, then dispose.
      comp.render(100);
      comp.dispose?.();
      expect(resolved).toBe(false);
      return undefined;
    });
    const select = vi.fn(async (_title: string, opts: string[]) => opts[0]);
    const ctx = {
      cwd: process.cwd(),
      hasUI: true,
      mode: "tui",
      sessionManager: { getSessionId: () => "s1", getSessionFile: () => undefined },
      ui: {
        theme: plainTheme,
        setStatus: vi.fn(),
        setWidget: vi.fn(),
        notify: vi.fn(),
        onTerminalInput: vi.fn(() => () => {}),
        getEditorText: () => "",
        select,
        custom,
      },
    } as any;

    bgBashExtension(pi, {
      resolveShell: () => ({ shell: "bash", args: ["-c"] }),
    });
    cleanups.push(() => {
      for (const h of handlers.session_shutdown ?? []) h({}, ctx);
    });
    for (const h of handlers.session_start ?? []) h({}, ctx);

    expect(renderers.has("bg-bash")).toBe(true);

    const bash = tools.get("bash");
    await bash.execute("tc-ui", { command: "echo hi-from-bg; sleep 5", background: true }, undefined, undefined, ctx);
    await new Promise((r) => setTimeout(r, 80));

    const bgCmd = commands.get("bg");
    await bgCmd.handler("", ctx);
    expect(select).toHaveBeenCalledTimes(1);
    expect(custom).toHaveBeenCalledTimes(1);

    await bgCmd.handler("view bg-1", ctx);
    expect(custom).toHaveBeenCalledTimes(2);
  });
});
