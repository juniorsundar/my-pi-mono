// Zen: the Reading Column (CONTEXT.md, Zen). In pi's fullscreen mode, pi's whole screen (transcript,
// editor, widgets, footer) is laid out in a centred column no wider than `zen.maxWidth`, so a wide
// terminal does not stretch every line from edge to edge. Below that width nothing changes.
//
// pi lays its fullscreen screen out from one layout root. This wraps that root in a column that tells
// pi's layout engine "blank | pi's root | blank" with exact widths, so the engine places pi's root
// itself and mouse clicks, selection and wheel scrolling still land on it. It fails silently: in pi's
// regular mode, or when pi's layout cannot be found, it does nothing.

import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";
import { type Component, isViewportTUI, type TUI, visibleWidth } from "@earendil-works/pi-tui";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DEFAULT_MAX_WIDTH = 100;

// shortcut: pi-tui's layout engine finds a component's layout through this registered symbol, which
// pi-tui does not export; Symbol.for makes it the same symbol pi uses. Covered by the layout engine
// tests; if pi-tui renames it, the column falls back to padding lines and mouse positions drift.
const LAYOUT_NODE = Symbol.for("@earendil-works/pi-tui/layout-node");
// Marks a column, so one left installed by an earlier load of this extension (/reload) is recognised.
const READING_COLUMN = Symbol.for("my-pi-mono/zen/reading-column");

const blank = (): Component => ({ render: () => [], invalidate() {} });

class ReadingColumn implements Component {
  readonly [READING_COLUMN] = true;
  private readonly left = blank();
  private readonly right = blank();

  constructor(
    readonly root: Component,
    private readonly maxWidth: number,
    private readonly columns: () => number,
  ) {}

  /** The column's width, and the spare width either side of it: an odd column goes to the right. */
  private split(width: number) {
    const content = Math.min(width, this.maxWidth);
    const left = Math.floor((width - content) / 2);
    return { left, content, right: width - content - left };
  }

  // What pi's fullscreen renderer lays out every frame. Exact bases leave the engine nothing to share
  // out: its own spreading of spare width gives the first growing entry more than its half.
  [LAYOUT_NODE]() {
    const { left, content, right } = this.split(this.columns());
    return {
      type: "hstack" as const,
      gap: 0,
      align: "stretch" as const,
      entries: [
        { component: this.left, basis: left },
        { component: this.root, basis: content },
        { component: this.right, basis: right },
      ],
    };
  }

  render(width: number): string[] {
    const { left, content } = this.split(width);
    const margin = " ".repeat(left);
    return this.root
      .render(content)
      .map((line) => margin + line + " ".repeat(Math.max(0, width - left - visibleWidth(line))));
  }

  invalidate(): void {
    this.root.invalidate();
  }
}

const isColumn = (component: unknown): component is ReadingColumn =>
  typeof component === "object" && component !== null && READING_COLUMN in component;

// shortcut: pi-tui's fullscreen renderer keeps its layout root in a field its types mark private, and
// nothing public reads it; upgrade when pi-tui offers a getter. A rename leaves this undefined, and
// zen then does nothing.
const currentRoot = (tui: TUI): Component | undefined => (tui as unknown as { layoutRoot?: Component }).layoutRoot;

/** pi's own layout root, under any columns wrapped around it. */
function piRoot(tui: TUI): Component | undefined {
  let root = currentRoot(tui);
  while (isColumn(root)) root = root.root;
  return root;
}

function wrap(tui: TUI, maxWidth: number): void {
  if (!isViewportTUI(tui)) return;
  const root = piRoot(tui);
  if (root) tui.setLayoutRoot(new ReadingColumn(root, maxWidth, () => tui.terminal.columns));
}

function unwrap(tui: TUI): void {
  if (!isViewportTUI(tui)) return;
  const root = piRoot(tui);
  if (root) tui.setLayoutRoot(root);
}

/**
 * `zen.maxWidth` from the first settings file that sets `zen`; anything but a positive whole number is the
 * default. A file with a `zen` section decides even without a valid `maxWidth`, so the project's settings
 * win outright, as `subagents.enabled` does.
 */
function readMaxWidth(paths: readonly string[]): number {
  for (const path of paths) {
    let settings: unknown;
    try {
      settings = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      continue; // missing or unreadable: the next file decides
    }
    if (typeof settings !== "object" || settings === null || !("zen" in settings)) continue;
    const maxWidth = (settings as { zen?: { maxWidth?: unknown } }).zen?.maxWidth;
    return Number.isInteger(maxWidth) && (maxWidth as number) > 0 ? (maxWidth as number) : DEFAULT_MAX_WIDTH;
  }
  return DEFAULT_MAX_WIDTH;
}

export interface ZenOptions {
  /** Settings files to read `zen.maxWidth` from, first wins. Default: the project's, then the global one. */
  settingsPaths?: readonly string[];
}

export default function zenExtension(pi: ExtensionAPI, options: ZenOptions = {}) {
  let tui: TUI | undefined;
  let maxWidth = DEFAULT_MAX_WIDTH;

  pi.on("session_start", (_event, ctx) => {
    if (!ctx.hasUI) return;
    maxWidth = readMaxWidth(
      options.settingsPaths ?? [join(ctx.cwd, ".pi", "settings.json"), join(getAgentDir(), "settings.json")],
    );
    // Widgets are the one place pi hands an extension its renderer. This one renders no lines.
    ctx.ui.setWidget(
      "zen",
      (renderer) => {
        tui = renderer;
        wrap(renderer, maxWidth);
        return blank();
      },
      { placement: "belowEditor" },
    );
  });

  pi.registerCommand("zen", {
    description: "Turn the Reading Column on or off: pi's screen centred and at most zen.maxWidth wide",
    handler: async () => {
      if (!tui) return;
      // Off when the column is in place; otherwise on, which also restores it after pi remounted its layout.
      if (isColumn(currentRoot(tui))) unwrap(tui);
      else wrap(tui, maxWidth);
    },
  });
}
