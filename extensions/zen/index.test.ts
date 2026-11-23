import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Text, TuiAltScreen, TuiMainScreen, VStack, type Component, visibleWidth } from "@earendil-works/pi-tui";
// The layout engine the fullscreen renderer draws each frame with, and its mouse hit-testing.
import { getLayoutBoxesAt, renderLayoutFrame } from "@earendil-works/pi-tui/dist/layout.js";
import zenExtension from "./index.js";

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "zen-test-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const fakeTerminal = (columns: number) => ({ columns, rows: 30, write() {}, on() {}, off() {} }) as any;

/** pi's fullscreen renderer with pi's own layout root installed, as pi leaves it before session_start. */
function fullscreen(columns = 200, root: Component = new Text("pi says hello", 0, 0)) {
  const tui = new TuiAltScreen(fakeTerminal(columns), false, undefined);
  tui.setLayoutRoot(root);
  return { tui, root };
}

const layoutRoot = (tui: unknown) => (tui as { layoutRoot?: Component }).layoutRoot;

/** Loads the extension and starts a session whose UI hands widget factories this TUI. */
async function start(tui: unknown, options: { cwd?: string; settingsPaths?: string[]; hasUI?: boolean } = {}) {
  const handlers = new Map<string, (event: any, ctx: any) => unknown>();
  const commands = new Map<string, { handler: (args: string, ctx: any) => Promise<void> }>();
  const pi = {
    on: (name: string, handler: any) => handlers.set(name, handler),
    registerCommand: (name: string, command: any) => commands.set(name, command),
  };
  const notify = vi.fn();
  const setWidget = vi.fn((_key: string, content: unknown) => {
    if (typeof content === "function") (content as (tui: unknown, theme: unknown) => unknown)(tui, {});
  });
  const ctx = { cwd: options.cwd ?? tempDir(), hasUI: options.hasUI ?? true, ui: { notify, setWidget } };
  zenExtension(pi as any, { settingsPaths: options.settingsPaths ?? [] });
  await handlers.get("session_start")?.({ type: "session_start", reason: "startup" }, ctx);
  const zen = () => commands.get("zen")!.handler("", ctx);
  return { handlers, commands, notify, setWidget, ctx, zen };
}

/** Each rendered line as [blank columns on the left, visible width]. */
function shape(lines: readonly string[], marker: string): Array<[number, number]> {
  return lines.map((line) => [visibleWidth(line.slice(0, line.indexOf(marker))), visibleWidth(line)]);
}

describe("zen: the Reading Column", () => {
  it("wraps pi's layout on session start: content 100 columns wide, centred, at 200 columns", async () => {
    const { tui } = fullscreen(200);
    await start(tui);
    expect(shape(tui.render(200), "pi says"), "50 blank, then content, padded to the full width").toEqual([[50, 200]]);
  });

  it("wraps long content at the column width, not the terminal width", async () => {
    const { tui } = fullscreen(200, new Text("x".repeat(150), 0, 0));
    await start(tui);
    const lines = tui.render(200);
    expect(lines.map((line) => (line.match(/x/g) ?? []).length)).toEqual([100, 50]);
    expect(shape(lines, "x").map(([left]) => left)).toEqual([50, 50]);
  });

  it("is the full width below the maximum, and an odd spare column goes to the right", async () => {
    const { tui } = fullscreen(80);
    await start(tui);
    expect(shape(tui.render(80), "pi says")).toEqual([[0, 80]]);
    expect(shape(tui.render(100), "pi says")).toEqual([[0, 100]]);
    expect(shape(tui.render(151), "pi says")).toEqual([[25, 151]]); // 51 spare: 25 left, 26 right
  });

  it("is laid out by pi's layout engine at the same place, so mouse clicks land on pi's layout", async () => {
    const { tui, root } = fullscreen(151, new VStack([new Text("pi says hello", 0, 0)]));
    await start(tui);
    const frame = renderLayoutFrame(layoutRoot(tui)!, 151, 10, () => {});
    const hit = (x: number) => getLayoutBoxesAt(frame, x, 0).some((box) => box.component === root);
    expect([hit(24), hit(25), hit(124), hit(125)]).toEqual([false, true, true, false]);
    expect(shape(frame.lines.slice(0, 1), "pi says")).toEqual([[25, 151]]);
  });

  it("/zen gives pi its own layout back, and a second /zen wraps it again", async () => {
    const { tui, root } = fullscreen(200);
    const { zen } = await start(tui);
    await zen();
    expect(layoutRoot(tui)).toBe(root);
    expect(shape(tui.render(200), "pi says")).toEqual([[0, 200]]);
    await zen();
    expect(shape(tui.render(200), "pi says")).toEqual([[50, 200]]);
  });

  it("/zen puts the column back after pi installs its own layout again (a renderer switch)", async () => {
    const { tui, root } = fullscreen(200);
    const { zen } = await start(tui);
    tui.setLayoutRoot(root); // what pi does when it remounts its layout
    await zen();
    expect(shape(tui.render(200), "pi says")).toEqual([[50, 200]]);
  });

  it("never wraps twice: not on a second session start, nor after the extension is loaded again", async () => {
    const { tui } = fullscreen(200);
    const first = await start(tui);
    await first.handlers.get("session_start")!({ type: "session_start", reason: "new" }, first.ctx);
    await start(tui); // /reload loads the extension anew while its column is still installed
    expect(shape(tui.render(200), "pi says")).toEqual([[50, 200]]);
  });

  it("leaves pi's regular renderer alone, silently", async () => {
    const tui = new TuiMainScreen(fakeTerminal(200), false, undefined);
    tui.addChild(new Text("pi says hello", 0, 0));
    const { zen, notify } = await start(tui);
    await zen();
    expect(shape(tui.render(200), "pi says")).toEqual([[0, 200]]);
    expect(notify).not.toHaveBeenCalled();
  });

  it("leaves pi alone, silently, when its layout cannot be found", async () => {
    const tui = new TuiAltScreen(fakeTerminal(200), false, undefined); // no layout root installed
    const setLayoutRoot = vi.spyOn(tui, "setLayoutRoot");
    const { zen, notify } = await start(tui);
    await zen();
    expect(setLayoutRoot).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("does nothing without a UI", async () => {
    const { tui, root } = fullscreen(200);
    const { setWidget } = await start(tui, { hasUI: false });
    expect(setWidget).not.toHaveBeenCalled();
    expect(layoutRoot(tui)).toBe(root);
  });

  it("adds nothing to the screen: the widget it uses to reach pi's renderer renders no lines", async () => {
    const { tui } = fullscreen(200);
    const { setWidget } = await start(tui);
    const [, factory, options] = setWidget.mock.calls[0] as unknown as [string, (tui: unknown, theme: unknown) => Component, unknown];
    expect(factory(tui, {}).render(200)).toEqual([]);
    expect(options).toEqual({ placement: "belowEditor" });
  });
});

describe("zen: zen.maxWidth from settings.json", () => {
  const settings = (dir: string, value: unknown) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "settings.json"), JSON.stringify(value));
    return join(dir, "settings.json");
  };
  const leftMargin = async (settingsPaths: string[]) => {
    const { tui } = fullscreen(200);
    await start(tui, { settingsPaths });
    return shape(tui.render(200), "pi says")[0][0];
  };

  it("takes the first file that sets zen, so the project's wins over the global one", async () => {
    const project = settings(join(tempDir(), ".pi"), { zen: { maxWidth: 120 } });
    const global = settings(tempDir(), { zen: { maxWidth: 60 } });
    expect(await leftMargin([project, global])).toBe(40);
    const projectWithoutZen = settings(join(tempDir(), ".pi"), { theme: "dark" });
    expect(await leftMargin([projectWithoutZen, global])).toBe(70);
  });

  it("falls back to 100 for anything but a positive whole number, or no setting at all", async () => {
    for (const maxWidth of [0, -5, 3.5, "wide", null]) {
      expect(await leftMargin([settings(tempDir(), { zen: { maxWidth } })]), String(maxWidth)).toBe(50);
    }
    const broken = join(tempDir(), "settings.json");
    writeFileSync(broken, "{ not json");
    expect(await leftMargin([broken])).toBe(50);
    expect(await leftMargin([join(tempDir(), "missing.json")])).toBe(50);
  });

  it("reads the project's .pi/settings.json from the session's folder by default", async () => {
    const cwd = tempDir();
    settings(join(cwd, ".pi"), { zen: { maxWidth: 150 } });
    const { tui } = fullscreen(200);
    const handlers = new Map<string, any>();
    zenExtension({ on: (n: string, h: any) => handlers.set(n, h), registerCommand() {} } as any);
    await handlers.get("session_start")({ type: "session_start" }, {
      cwd,
      hasUI: true,
      ui: { notify() {}, setWidget: (_k: string, f: any) => f(tui, {}) },
    });
    expect(shape(tui.render(200), "pi says")[0][0]).toBe(25);
  });
});
