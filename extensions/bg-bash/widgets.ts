// Claude Code / pi-subagents-style UI for background bash tasks:
// - BgBashWidget: above-editor live tree showing running tasks, spinner, elapsed/lines,
//   and latest printed output line (`⎿  ...`), plus briefly lingering completed tasks.
// - BgBashFleet: below-editor navigable FleetView (`main` + background tasks) with
//   keyboard navigation (↓/→ at empty prompt, ↑/↓, Enter to open & follow, x to kill, Esc)
//   and fullscreen mouse hover/click support.

import {
  isKeyRelease,
  Key,
  matchesKey,
  type ScrollViewScrollbar,
  type TuiMouseEvent,
  type TuiMouseEventResult,
  truncateToWidth,
  visibleWidth,
} from "@earendil-works/pi-tui";
import { type BgBashManager, type BgTaskSummary, formatBytes } from "./runner.js";
import {
  BgBashViewer,
  formatElapsedCompact,
  getViewerOverlayOptions,
  type ViewerKeybindings,
  type ViewerTheme,
} from "./viewer.js";

export const WIDGET_KEY = "bg-bash-widget";
export const FLEET_KEY = "bg-bash-fleet";

export const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

const MAX_WIDGET_LINES = 12;
const MAX_FLEET_ROWS = 5;
const WIDGET_TICK_MS = 100;
const FLEET_TICK_MS = 200;
const FLEET_FINISHED_LINGER_MS = 4000;
const WIDGET_SUCCESS_LINGER_MS = 5000;
const WIDGET_ERROR_LINGER_MS = 8000;

export type BgBashUICtx = {
  setWidget?(
    key: string,
    content:
      | undefined
      | ((
          tui: any,
          theme: ViewerTheme,
        ) => {
          render(width: number): string[];
          invalidate(): void;
          dispose?(): void;
          handleMouse?(event: TuiMouseEvent): TuiMouseEventResult | undefined;
        }),
    options?: { placement?: "aboveEditor" | "belowEditor" },
  ): void;
  onTerminalInput?(
    handler: (data: string) => { consume?: boolean; data?: string } | undefined,
  ): () => void;
  getEditorText?(): string;
  notify(message: string, type?: "info" | "warning" | "error"): void;
  custom?<T>(
    factory: (
      tui: any,
      theme: ViewerTheme,
      keybindings: ViewerKeybindings | undefined,
      done: (result: T) => void,
    ) => {
      render(width: number): string[];
      invalidate(): void;
      dispose?(): void;
      handleInput?(data: string): void;
      handleMouse?(event: TuiMouseEvent): TuiMouseEventResult | undefined;
    },
    options?: { overlay?: boolean; overlayOptions?: unknown; onHandle?: (handle: unknown) => void },
  ): Promise<T>;
};

function boldText(theme: ViewerTheme, text: string): string {
  return typeof theme.bold === "function" ? theme.bold(text) : text;
}

function singleLineCommand(command: string): string {
  return command.replace(/\s+/g, " ").trim();
}

function rightAlign(left: string, right: string, width: number): string {
  const rightW = visibleWidth(right);
  const maxLeft = Math.max(0, width - rightW - 1);
  const leftClamped = truncateToWidth(left, maxLeft);
  const gap = Math.max(1, width - visibleWidth(leftClamped) - rightW);
  return truncateToWidth(leftClamped + " ".repeat(gap) + right, width);
}

function formatLineCount(lines: number): string {
  return `${lines} line${lines === 1 ? "" : "s"}`;
}

// ---- Above-editor live widget ----

export class BgBashWidget {
  private ui: BgBashUICtx | undefined;
  private tui: any | undefined;
  private widgetRegistered = false;
  private frame = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private unsubManager: (() => void) | undefined;

  constructor(
    private readonly manager: BgBashManager,
    private readonly getViewingTaskId: () => string | undefined = () => undefined,
  ) {
    this.unsubManager = this.manager.subscribe(() => {
      this.update();
    });
  }

  setUICtx(ui: BgBashUICtx | undefined): void {
    if (ui === this.ui) return;
    this.ui = ui;
    this.widgetRegistered = false;
    this.tui = undefined;
    this.update();
  }

  private visibleTasks(): { running: BgTaskSummary[]; finished: BgTaskSummary[] } {
    const now = Date.now();
    const viewingId = this.getViewingTaskId();
    const all = this.manager.list().sort((a, b) => a.startedAt - b.startedAt);
    const running: BgTaskSummary[] = [];
    const finished: BgTaskSummary[] = [];
    for (const task of all) {
      if (task.status === "running") {
        running.push(task);
      } else {
        const lingerMs =
          task.status === "completed" ? WIDGET_SUCCESS_LINGER_MS : WIDGET_ERROR_LINGER_MS;
        if (
          task.id === viewingId ||
          task.endedAt === undefined ||
          now - task.endedAt < lingerMs
        ) {
          finished.push(task);
        }
      }
    }
    return { running, finished };
  }

  private ensureTimer(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.update(), WIDGET_TICK_MS);
    this.timer.unref?.();
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  update(): void {
    if (!this.ui || typeof this.ui.setWidget !== "function") return;
    const { running, finished } = this.visibleTasks();
    const hasAny = running.length > 0 || finished.length > 0;

    if (!hasAny) {
      if (this.widgetRegistered) {
        this.ui.setWidget(WIDGET_KEY, undefined);
        this.widgetRegistered = false;
        this.tui = undefined;
      }
      this.stopTimer();
      return;
    }

    this.frame++;
    this.ensureTimer();

    if (!this.widgetRegistered) {
      this.ui.setWidget(
        WIDGET_KEY,
        (tui, theme) => {
          this.tui = tui;
          return {
            render: (width: number) => this.renderWidget(width, tui, theme),
            invalidate: () => {
              this.widgetRegistered = false;
              this.tui = undefined;
            },
          };
        },
        { placement: "aboveEditor" },
      );
      this.widgetRegistered = true;
    } else {
      this.tui?.requestRender();
    }
  }

  renderWidget(width: number, tui: any, theme: ViewerTheme): string[] {
    const { running, finished } = this.visibleTasks();
    if (running.length === 0 && finished.length === 0) return [];

    const w = width > 0 ? width : (tui?.terminal?.columns ?? 80);
    const trunc = (line: string) => truncateToWidth(line, w);
    const hasRunning = running.length > 0;
    const headingColor = hasRunning ? "accent" : "dim";
    const headingIcon = hasRunning ? "●" : "○";
    const spinner = SPINNER[this.frame % SPINNER.length]!;

    const finishedLines: string[] = finished.map((task) =>
      trunc(`${theme.fg("dim", "├─")} ${this.renderFinishedSummary(task, theme)}`),
    );

    const runningPairs: [string, string][] = running.map((task) => {
      const elapsed = formatElapsedCompact(Date.now() - task.startedAt);
      const statsParts = [elapsed];
      if (task.totalLines > 0) {
        statsParts.push(`${formatLineCount(task.totalLines)} (${formatBytes(task.totalBytes)})`);
      }
      const cmd = singleLineCommand(task.command);
      const header = trunc(
        `${theme.fg("dim", "├─")} ${theme.fg("accent", spinner)} ${boldText(theme, task.id)}  ${theme.fg("muted", cmd)} ${theme.fg("dim", "·")} ${theme.fg("dim", statsParts.join(" · "))}`,
      );
      const activityText = task.lastLine || "running…";
      const activity = trunc(`${theme.fg("dim", "│  ")}${theme.fg("dim", `  ⎿  ${activityText}`)}`);
      return [header, activity];
    });

    const lines: string[] = [
      trunc(`${theme.fg(headingColor, headingIcon)} ${theme.fg(headingColor, "Background bash")}`),
    ];

    const maxBody = MAX_WIDGET_LINES - 1;
    const totalBody = finishedLines.length + runningPairs.length * 2;

    if (totalBody <= maxBody) {
      lines.push(...finishedLines);
      for (const pair of runningPairs) lines.push(pair[0], pair[1]);

      // Swap last item's tree connector ├─ → └─ and │ → space.
      if (lines.length > 1) {
        const last = lines.length - 1;
        if (runningPairs.length > 0) {
          if (last >= 2) {
            lines[last - 1] = lines[last - 1]!.replace("├─", "└─");
            lines[last] = lines[last]!.replace("│  ", "   ");
          }
        } else {
          lines[last] = lines[last]!.replace("├─", "└─");
        }
      }
    } else {
      let budget = maxBody - 1; // reserve 1 line for overflow summary
      let hiddenRunning = 0;
      let hiddenFinished = 0;

      for (const pair of runningPairs) {
        if (budget >= 2) {
          lines.push(pair[0], pair[1]);
          budget -= 2;
        } else {
          hiddenRunning++;
        }
      }
      for (const fl of finishedLines) {
        if (budget >= 1) {
          lines.push(fl);
          budget -= 1;
        } else {
          hiddenFinished++;
        }
      }

      const overflowParts: string[] = [];
      if (hiddenRunning > 0) overflowParts.push(`${hiddenRunning} running`);
      if (hiddenFinished > 0) overflowParts.push(`${hiddenFinished} finished`);
      lines.push(
        trunc(
          `${theme.fg("dim", "└─")} ${theme.fg("dim", `+${hiddenRunning + hiddenFinished} more (${overflowParts.join(", ")})`)}`,
        ),
      );
    }

    return lines;
  }

  private renderFinishedSummary(task: BgTaskSummary, theme: ViewerTheme): string {
    const elapsed = formatElapsedCompact((task.endedAt ?? Date.now()) - task.startedAt);
    const cmd = singleLineCommand(task.command);

    let icon: string;
    let statusText: string;
    if (task.status === "completed") {
      icon = theme.fg("success", "✓");
      statusText = theme.fg("dim", "exit 0");
    } else if (task.status === "killed") {
      icon = theme.fg("dim", "■");
      statusText = theme.fg("dim", "killed");
    } else if (task.status === "timed_out") {
      icon = theme.fg("error", "✗");
      statusText = theme.fg("error", "timed out");
    } else if (task.status === "failed") {
      icon = theme.fg("error", "✗");
      statusText = theme.fg("error", `exit ${task.exitCode ?? "?"}`);
    } else {
      icon = theme.fg("error", "✗");
      statusText = theme.fg("error", "error");
    }

    const parts = [elapsed];
    if (task.totalLines > 0) parts.push(formatLineCount(task.totalLines));
    return `${icon} ${theme.fg("dim", task.id)}  ${theme.fg("dim", cmd)} ${theme.fg("dim", "·")} ${theme.fg("dim", parts.join(" · "))} ${theme.fg("dim", "·")} ${statusText}`;
  }

  dispose(): void {
    this.stopTimer();
    this.unsubManager?.();
    this.unsubManager = undefined;
    if (this.ui && this.widgetRegistered && typeof this.ui.setWidget === "function") {
      this.ui.setWidget(WIDGET_KEY, undefined);
    }
    this.widgetRegistered = false;
    this.tui = undefined;
    this.ui = undefined;
  }
}

// ---- Below-editor Claude Code-style FleetView ----

type FleetEntry = { kind: "main" } | { kind: "task"; task: BgTaskSummary };

function entryKey(entry: FleetEntry | undefined): string | undefined {
  if (!entry) return undefined;
  return entry.kind === "main" ? "main" : `task:${entry.task.id}`;
}

export class BgBashFleet {
  private ui: BgBashUICtx | undefined;
  private tui: any | undefined;
  private widgetRegistered = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private unsubManager: (() => void) | undefined;

  private active = false;
  private selectedIndex = 0;
  private selectedKey: string | undefined;
  private selectedKeyIndex = 0;
  private hoverIndex: number | undefined;
  private lineRoster: (number | undefined)[] = [];
  private killArmedId: string | undefined;

  private viewerClose: (() => void) | undefined;
  private viewingTaskId: string | undefined;

  constructor(
    private readonly manager: BgBashManager,
    private readonly options: {
      isPromptActive?: () => boolean;
      getScrollbarMode?: () => ScrollViewScrollbar;
      onStateChange?: () => void;
    } = {},
  ) {
    this.unsubManager = this.manager.subscribe(() => {
      this.update();
    });
  }

  getViewingTaskId(): string | undefined {
    return this.viewingTaskId;
  }

  isActive(): boolean {
    return this.active;
  }

  isViewerOpen(): boolean {
    return this.viewerClose !== undefined || this.viewingTaskId !== undefined;
  }

  setUICtx(ui: BgBashUICtx | undefined): void {
    if (ui === this.ui) return;
    this.ui = ui;
    this.widgetRegistered = false;
    this.tui = undefined;
    this.update();
  }

  editorHasFocus(): boolean {
    const focused = (this.tui as { focusedComponent?: unknown } | undefined)?.focusedComponent;
    if (focused == null) return true;
    const c = focused as { getText?: unknown; setText?: unknown };
    return typeof c.getText === "function" && typeof c.setText === "function";
  }

  private visibleTasks(): BgTaskSummary[] {
    const now = Date.now();
    return this.manager
      .list()
      .filter(
        (task) =>
          task.status === "running" ||
          task.id === this.viewingTaskId ||
          task.endedAt === undefined ||
          now - task.endedAt < FLEET_FINISHED_LINGER_MS,
      )
      .sort((a, b) => a.startedAt - b.startedAt);
  }

  private roster(): FleetEntry[] {
    return [
      { kind: "main" },
      ...this.visibleTasks().map((task) => ({ kind: "task" as const, task })),
    ];
  }

  private clampSelection(): void {
    const roster = this.roster();
    if (this.selectedKey !== undefined && this.selectedIndex === this.selectedKeyIndex) {
      const idx = roster.findIndex((entry) => entryKey(entry) === this.selectedKey);
      if (idx >= 0) this.selectedIndex = idx;
    }
    const max = roster.length - 1;
    if (this.selectedIndex > max) this.selectedIndex = Math.max(0, max);
    if (this.selectedIndex < 0) this.selectedIndex = 0;
    if (this.hoverIndex !== undefined && this.hoverIndex > max) this.hoverIndex = undefined;
    this.selectedKey = entryKey(roster[this.selectedIndex]);
    this.selectedKeyIndex = this.selectedIndex;

    if (this.killArmedId) {
      const armedStillRunning = roster.some(
        (e) => e.kind === "task" && e.task.id === this.killArmedId && e.task.status === "running",
      );
      if (!armedStillRunning) this.killArmedId = undefined;
    }
  }

  private ensureTimer(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.update(), FLEET_TICK_MS);
    this.timer.unref?.();
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  update(): void {
    if (!this.ui || typeof this.ui.setWidget !== "function") return;
    const hasRows = this.roster().length > 1;

    if (!hasRows) {
      if (this.widgetRegistered) {
        this.ui.setWidget(FLEET_KEY, undefined);
        this.widgetRegistered = false;
        this.tui = undefined;
      }
      this.stopTimer();
      this.active = false;
      this.selectedIndex = 0;
      this.selectedKey = undefined;
      this.killArmedId = undefined;
      return;
    }

    this.clampSelection();
    this.ensureTimer();

    if (!this.widgetRegistered) {
      this.ui.setWidget(
        FLEET_KEY,
        (tui, theme) => {
          this.tui = tui;
          return {
            render: (w: number) => this.renderBar(w, theme),
            invalidate: () => {
              this.widgetRegistered = false;
              this.tui = undefined;
            },
            handleMouse: (event: TuiMouseEvent) => this.handleMouse(event),
          };
        },
        { placement: "belowEditor" },
      );
      this.widgetRegistered = true;
    } else {
      this.tui?.requestRender();
    }
  }

  /** Handle raw terminal input from `ctx.ui.onTerminalInput`. */
  handleKey(data: string): { consume?: boolean; data?: string } | undefined {
    if (!this.ui) return undefined;
    if (isKeyRelease(data)) return undefined;
    if (this.isViewerOpen()) return undefined;
    if (this.options.isPromptActive?.()) {
      if (this.active) this.deactivate();
      return undefined;
    }

    if (this.active && this.hoverIndex !== undefined) {
      this.selectedIndex = this.hoverIndex;
    }
    this.hoverIndex = undefined;

    if (!this.editorHasFocus()) {
      if (this.active) this.deactivate();
      return undefined;
    }

    if (!this.active) {
      const isActivator = matchesKey(data, "down") || matchesKey(data, "right");
      const editorEmpty =
        typeof this.ui.getEditorText === "function" ? this.ui.getEditorText() === "" : false;
      if (isActivator && this.roster().length > 1 && editorEmpty) {
        this.active = true;
        // Land on the first background task so ↓ + Enter opens it immediately.
        this.selectedIndex = 1;
        this.selectedKey = entryKey(this.roster()[1]);
        this.selectedKeyIndex = 1;
        this.killArmedId = undefined;
        this.update();
        return { consume: true };
      }
      return undefined;
    }

    this.clampSelection();
    const roster = this.roster();

    if (matchesKey(data, "down")) {
      this.killArmedId = undefined;
      this.selectedIndex = Math.min(roster.length - 1, this.selectedIndex + 1);
      this.selectedKey = entryKey(roster[this.selectedIndex]);
      this.selectedKeyIndex = this.selectedIndex;
      this.update();
      return { consume: true };
    }
    if (matchesKey(data, "up")) {
      this.killArmedId = undefined;
      if (this.selectedIndex === 0) {
        this.deactivate();
        return { consume: true };
      }
      this.selectedIndex -= 1;
      this.selectedKey = entryKey(roster[this.selectedIndex]);
      this.selectedKeyIndex = this.selectedIndex;
      this.update();
      return { consume: true };
    }
    if (matchesKey(data, "escape")) {
      this.deactivate();
      return { consume: true };
    }
    if (matchesKey(data, Key.enter)) {
      this.killArmedId = undefined;
      this.openSelected();
      return { consume: true };
    }
    if (matchesKey(data, "x")) {
      const selected = roster[this.selectedIndex];
      if (selected && selected.kind === "task" && selected.task.status === "running") {
        if (this.killArmedId === selected.task.id) {
          this.killArmedId = undefined;
          const killed = this.manager.kill(selected.task.id, true);
          if (killed) {
            this.ui.notify(`Killed background task ${selected.task.id}.`, "info");
          }
        } else {
          this.killArmedId = selected.task.id;
        }
        this.update();
      }
      return { consume: true };
    }

    // Any other key exits list navigation and flows to the prompt editor.
    this.deactivate();
    return undefined;
  }

  handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
    if (!this.ui) return undefined;
    if (this.isViewerOpen()) return undefined;
    if (this.options.isPromptActive?.() || !this.editorHasFocus()) return undefined;

    const index = this.lineRoster[event.y];
    if (event.type === "move") {
      if (index === this.hoverIndex) return undefined;
      this.hoverIndex = index;
      return { handled: true, render: true };
    }
    if (index === undefined || event.button !== "left") return undefined;
    if (event.type === "press") return { handled: true };
    if (event.type === "click") {
      this.hoverIndex = undefined;
      this.killArmedId = undefined;
      this.selectedIndex = index;
      this.selectedKey = entryKey(this.roster()[index]);
      this.selectedKeyIndex = index;
      this.openSelected();
      return { handled: true };
    }
    return undefined;
  }

  /** Open the live output viewer overlay for a specific task id. */
  async openViewer(taskId: string, uiOverride?: BgBashUICtx): Promise<void> {
    const ui = uiOverride ?? this.ui;
    if (!ui || typeof ui.custom !== "function") {
      ui?.notify("Interactive viewer is only available in TUI mode.", "warning");
      return;
    }
    const summary = this.manager.getSummary(taskId);
    if (!summary) {
      ui.notify(`No background bash task with id "${taskId}".`, "warning");
      return;
    }

    this.viewingTaskId = taskId;
    this.options.onStateChange?.();
    this.update();

    let overlayOptions = getViewerOverlayOptions({ mode: "regular" });
    try {
      await ui.custom<undefined>(
        (tui, theme, keybindings, done) => {
          overlayOptions = getViewerOverlayOptions(tui);
          this.viewerClose = () => done(undefined);
          return new BgBashViewer(tui, this.manager, taskId, theme, done, {
            keybindings,
            scrollbarMode: this.options.getScrollbarMode?.() ?? "auto",
            onKill: (id) => {
              if (this.manager.kill(id, true)) {
                ui.notify(`Killed background task ${id}.`, "info");
              }
            },
          });
        },
        {
          overlay: true,
          overlayOptions: () => overlayOptions,
        },
      );
    } finally {
      this.clearViewer();
    }
  }

  private openSelected(): void {
    const entry = this.roster()[this.selectedIndex];
    if (!entry || entry.kind === "main") {
      this.deactivate();
      return;
    }
    void this.openViewer(entry.task.id);
  }

  private clearViewer(): void {
    const viewed = this.viewingTaskId;
    if (viewed !== undefined) {
      const idx = this.roster().findIndex((e) => e.kind === "task" && e.task.id === viewed);
      if (idx >= 0) {
        this.selectedIndex = idx;
        this.selectedKey = `task:${viewed}`;
        this.selectedKeyIndex = idx;
      }
    }
    this.viewerClose = undefined;
    this.viewingTaskId = undefined;
    this.options.onStateChange?.();
    this.update();
  }

  private deactivate(): void {
    this.active = false;
    this.killArmedId = undefined;
    this.selectedIndex = 0;
    this.selectedKey = "main";
    this.selectedKeyIndex = 0;
    this.update();
  }

  renderBar(width: number, theme: ViewerTheme): string[] {
    const rows = this.roster().slice(1) as Array<{ kind: "task"; task: BgTaskSummary }>;
    if (rows.length === 0) {
      this.lineRoster = [];
      return [];
    }

    const sel = Math.min(this.selectedIndex, rows.length);
    const cursor = this.hoverIndex ?? (this.active ? sel : undefined);

    let hint: string;
    if (this.active && this.killArmedId) {
      hint = `press x again to KILL ${this.killArmedId} · any other key cancels`;
    } else if (this.active) {
      const selected = rows[sel - 1];
      const killHint = selected?.task.status === "running" ? " · x kill" : "";
      hint = `↑↓ select · enter follow${killHint} · esc back`;
    } else {
      hint = "↓ to manage · → for bg bash";
    }

    const lines: string[] = [];
    const lineRoster: (number | undefined)[] = [];
    const push = (line: string, rosterIndex?: number): void => {
      lines.push(line);
      lineRoster.push(rosterIndex);
    };

    push(
      truncateToWidth(
        "  " + theme.fg(this.active && this.killArmedId ? "error" : "dim", hint),
        width,
      ),
    );
    push("");

    const mainInFront = this.viewingTaskId === undefined;
    push(
      truncateToWidth(
        `${this.gutter(0, cursor, theme)}${this.dot(mainInFront, theme)} ${cursor === 0 ? theme.fg("text", "main") : "main"}`,
        width,
      ),
      0,
    );

    const visible = Math.min(MAX_FLEET_ROWS, rows.length);
    const selRow = Math.max(0, sel - 1);
    const start = selRow < visible ? 0 : selRow - visible + 1;
    const hiddenBelow = rows.length - (start + visible);

    if (start > 0) push(rightAlign("", theme.fg("dim", `↑ ${start} more`), width));
    for (let i = start; i < start + visible; i++) {
      push(this.renderTaskRow(i + 1, cursor, rows[i]!.task, width, theme), i + 1);
    }
    if (hiddenBelow > 0) push(rightAlign("", theme.fg("dim", `↓ ${hiddenBelow} more`), width));
    // Trailing spacer so the below-editor widget does not sit flush against the footer.
    push("");

    this.lineRoster = lineRoster;
    return lines;
  }

  private gutter(rosterIndex: number, cursor: number | undefined, theme: ViewerTheme): string {
    return rosterIndex === cursor ? `${theme.fg("accent", "❯")} ` : "  ";
  }

  private dot(inFront: boolean, theme: ViewerTheme): string {
    return inFront ? theme.fg("accent", "●") : theme.fg("dim", "○");
  }

  private taskIcon(task: BgTaskSummary, theme: ViewerTheme): string {
    if (task.id === this.viewingTaskId) return theme.fg("accent", "●");
    switch (task.status) {
      case "running":
        return theme.fg("dim", "○");
      case "completed":
        return theme.fg("success", "✓");
      case "killed":
        return theme.fg("dim", "■");
      case "failed":
      case "timed_out":
      case "error":
        return theme.fg("error", "✗");
    }
  }

  private renderTaskRow(
    rosterIndex: number,
    cursor: number | undefined,
    task: BgTaskSummary,
    width: number,
    theme: ViewerTheme,
  ): string {
    const selected = rosterIndex === cursor;
    const icon = this.taskIcon(task, theme);
    const idText = selected
      ? boldText(theme, theme.fg("text", task.id))
      : theme.fg("muted", task.id);
    const cmd = singleLineCommand(task.command);
    const cmdText = selected ? theme.fg("text", cmd) : cmd;
    const left = `${this.gutter(rosterIndex, cursor, theme)}${icon} ${idText}  ${cmdText}`;

    const elapsed = formatElapsedCompact((task.endedAt ?? Date.now()) - task.startedAt);
    let stats: string;
    if (task.status === "running") {
      if (task.totalLines > 0) {
        stats = `${elapsed} · ${formatLineCount(task.totalLines)} · ${formatBytes(task.totalBytes)}`;
      } else {
        stats = `${elapsed} · running`;
      }
    } else if (task.status === "completed") {
      stats = `${elapsed} · exit 0`;
    } else if (task.status === "failed") {
      stats = `${elapsed} · exit ${task.exitCode ?? "?"}`;
    } else if (task.status === "timed_out") {
      stats = `${elapsed} · timed out`;
    } else {
      stats = `${elapsed} · ${task.status}`;
    }

    const right = selected ? theme.fg("text", stats) : theme.fg("dim", stats);
    return rightAlign(left, right, width);
  }

  dispose(): void {
    this.stopTimer();
    this.unsubManager?.();
    this.unsubManager = undefined;
    if (this.viewerClose) {
      this.viewerClose();
      this.viewerClose = undefined;
    }
    this.viewingTaskId = undefined;
    if (this.ui && this.widgetRegistered && typeof this.ui.setWidget === "function") {
      this.ui.setWidget(FLEET_KEY, undefined);
    }
    this.widgetRegistered = false;
    this.tui = undefined;
    this.active = false;
    this.killArmedId = undefined;
    this.ui = undefined;
  }
}
