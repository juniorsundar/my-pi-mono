// Live, auto-following output viewer overlay for background bash tasks.
// Supports both Pi's borderless fullscreen observer (with ScrollView, scrollbar,
// mouse support, and jump-to-latest divider) and regular floating modal mode.

import {
  type Component,
  type Focusable,
  isKeyRelease,
  type KeyId,
  matchesKey,
  type OverlayOptions,
  ScrollView,
  type ScrollViewScrollbar,
  stripTerminalSequences,
  type TUI,
  type TuiMouseEvent,
  type TuiMouseEventResult,
  truncateToWidth,
  visibleWidth,
  wrapTextWithAnsi,
} from "@earendil-works/pi-tui";
import { type BgBashManager, type BgTaskSummary, formatBytes } from "./runner.js";

export type ViewerTheme = {
  fg(color: string, text: string): string;
  bold?(text: string): string;
};

export type ViewerKeybindingId =
  | "tui.select.up"
  | "tui.select.down"
  | "tui.select.pageUp"
  | "tui.select.pageDown"
  | "tui.altScreen.top"
  | "tui.altScreen.bottom";

export interface ViewerKeybindings {
  matches(data: string, keybinding: ViewerKeybindingId): boolean;
  getKeys(keybinding: ViewerKeybindingId): KeyId[];
}

export interface BgBashViewerOptions {
  keybindings?: ViewerKeybindings;
  scrollbarMode?: ScrollViewScrollbar;
  onKill?: (id: string) => void;
}

const CHROME_LINES_BASE = 7; // top border + header + meta + sep + sep + footer + bottom border
const MIN_VIEWPORT = 3;
export const VIEWPORT_HEIGHT_PCT = 70;
const SCROLLBAR_WIDTH = 1;
const RENDER_COALESCE_MS = 40;
const CLOCK_TICK_MS = 1000;

export function getViewerOverlayOptions(tui: { mode?: string }): OverlayOptions {
  return tui.mode === "fullscreen"
    ? { anchor: "top-left", width: "100%", maxHeight: "100%", margin: 0 }
    : { anchor: "center", width: "90%", maxHeight: `${VIEWPORT_HEIGHT_PCT}%` };
}

export function formatElapsedCompact(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
}

/**
 * Format a key id like `ctrl+end` → `Ctrl+End` (matching Pi's hint display).
 */
function formatKeyLabel(key: KeyId): string {
  return key
    .split("+")
    .map((part) => {
      const display =
        process.platform === "darwin" && part.toLowerCase() === "alt" ? "option" : part;
      return display.charAt(0).toUpperCase() + display.slice(1);
    })
    .join("+");
}

/**
 * Normalize raw terminal output into displayable lines while preserving SGR colors:
 * - Normalizes CRLF to LF
 * - Resolves bare CR overwrites (e.g. progress bars) by keeping the final segment on each line
 * - Strips non-SGR escape sequences (OSC, cursor movement, erase) that could corrupt the TUI
 * - Expands tabs and drops stray C0 control bytes
 */
export function sanitizeOutputLines(raw: string): string[] {
  if (!raw) return [];
  const normalized = raw.replace(/\r\n/g, "\n");
  const rawLines = normalized.split("\n");
  // Drop a single trailing empty entry created by a terminal trailing newline.
  if (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop();
  }
  return rawLines.map((line) => {
    // Handle carriage-return progress overwrites on the same line.
    if (line.includes("\r")) {
      const parts = line.split("\r");
      let chosen = "";
      for (let i = parts.length - 1; i >= 0; i--) {
        if (parts[i]!.length > 0) {
          chosen = parts[i]!;
          break;
        }
      }
      line = chosen;
    }
    return sanitizeSingleLine(line);
  });
}

function sanitizeSingleLine(line: string): string {
  return (
    line
      // Strip OSC sequences (BEL or ST terminated)
      .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
      // Keep SGR CSI sequences (\x1b[...m), strip all other CSI sequences
      .replace(/\x1b\[([0-?]*[ -/]*)([@-~])/g, (match, _params, finalByte) =>
        finalByte === "m" ? match : "",
      )
      // Strip remaining 2-byte ESC sequences
      .replace(/\x1b[@-Z\\-_]/g, "")
      // Strip C0 control chars except tab and ESC
      .replace(/[\x00-\x08\x0b-\x1a\x1c-\x1f\x7f]/g, "")
      .replace(/\t/g, "  ")
  );
}

function boldText(theme: ViewerTheme, text: string): string {
  return typeof theme.bold === "function" ? theme.bold(text) : text;
}

function renderStatusIcon(status: BgTaskSummary["status"], theme: ViewerTheme): string {
  switch (status) {
    case "running":
      return theme.fg("accent", "●");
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

export class BgBashViewer implements Component, Focusable {
  focused = false;
  private readonly fullscreen: boolean;
  private readonly scrollView: ScrollView;
  private readonly keybindings?: ViewerKeybindings;
  private readonly onKill?: (id: string) => void;

  private scrollOffset = 0;
  private autoScroll = true;
  private newLines = 0;
  private lastKnownTotalLines = 0;
  private lastInnerW = 80;
  private closed = false;
  private killArmed = false;

  private viewport:
    | {
        width: number;
        top: number;
        height: number;
        maxScroll: number;
        thumbTop: number;
        thumbHeight: number;
      }
    | undefined;
  private scrollbarGrabOffset: number | undefined;
  private footerTargets: { start: number; end: number; key: string }[] = [];
  private latestTarget: { row: number; start: number; end: number } | undefined;

  private contentCache:
    | { version: number; status: string; width: number; lines: string[] }
    | undefined;

  private unsubscribe: (() => void) | undefined;
  private renderTimer: ReturnType<typeof setTimeout> | undefined;
  private clockTimer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly tui: TUI,
    private readonly manager: BgBashManager,
    private readonly taskId: string,
    private readonly theme: ViewerTheme,
    private readonly done: (result: undefined) => void,
    options: BgBashViewerOptions = {},
  ) {
    this.fullscreen = (tui as { mode?: string }).mode === "fullscreen";
    this.keybindings = options.keybindings;
    this.onKill = options.onKill;
    const scrollbarMode = options.scrollbarMode ?? "auto";

    this.scrollView = new ScrollView(
      {
        render: (width) => this.buildContentLines(width),
        invalidate: () => {
          this.contentCache = undefined;
        },
      },
      { follow: "end", scrollbar: this.fullscreen ? scrollbarMode : "hidden" },
    );

    const initial = this.manager.getSummary(this.taskId);
    this.lastKnownTotalLines = initial?.totalLines ?? 0;

    this.unsubscribe = this.manager.subscribe((event) => {
      if (this.closed) return;
      if (event.id !== undefined && event.id !== this.taskId) return;

      const summary = this.manager.getSummary(this.taskId);
      if (summary) {
        const delta = Math.max(0, summary.totalLines - this.lastKnownTotalLines);
        this.lastKnownTotalLines = summary.totalLines;
        if (delta > 0 && this.isPausedFollow()) {
          this.newLines += delta;
        }
        if (summary.status !== "running") {
          this.stopClockTimer();
        }
      }
      this.contentCache = undefined;
      this.scheduleRender(event.type === "change");
    });

    if (initial?.status === "running") {
      this.clockTimer = setInterval(() => {
        if (this.closed) return;
        const summary = this.manager.getSummary(this.taskId);
        if (!summary || summary.status !== "running") {
          this.stopClockTimer();
        }
        this.tui.requestRender();
      }, CLOCK_TICK_MS);
      this.clockTimer.unref?.();
    }
  }

  private isPausedFollow(): boolean {
    return this.fullscreen ? !this.scrollView.isFollowingEnd : !this.autoScroll;
  }

  private scheduleRender(immediate: boolean): void {
    if (immediate) {
      if (this.renderTimer) {
        clearTimeout(this.renderTimer);
        this.renderTimer = undefined;
      }
      this.tui.requestRender();
      return;
    }
    if (this.renderTimer) return;
    this.renderTimer = setTimeout(() => {
      this.renderTimer = undefined;
      if (!this.closed) this.tui.requestRender();
    }, RENDER_COALESCE_MS);
    this.renderTimer.unref?.();
  }

  private stopClockTimer(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = undefined;
    }
  }

  private matchesBinding(data: string, id: ViewerKeybindingId, fallback: KeyId): boolean {
    return this.keybindings ? this.keybindings.matches(data, id) : matchesKey(data, fallback);
  }

  private jumpToLatestLabel(): string {
    const keys = this.keybindings
      ? this.keybindings.getKeys("tui.altScreen.bottom")
      : (["ctrl+end"] as KeyId[]);
    return keys.length > 0 ? formatKeyLabel(keys[0]!) : "End";
  }

  private isRunning(): boolean {
    return this.manager.getSummary(this.taskId)?.status === "running";
  }

  private canKill(): boolean {
    return !!this.onKill && this.isRunning();
  }

  private jumpToLatest(): void {
    if (this.fullscreen) {
      this.scrollView.scrollToEnd();
    } else {
      const totalLines = this.buildContentLines(this.lastInnerW).length;
      const viewportHeight = this.viewportHeight();
      this.scrollOffset = Math.max(0, totalLines - viewportHeight);
      this.autoScroll = true;
    }
    this.newLines = 0;
    this.killArmed = false;
    this.tui.requestRender();
  }

  handleInput(data: string): void {
    if (this.closed) return;
    if (isKeyRelease(data)) return;

    if (
      this.matchesBinding(data, "tui.altScreen.bottom", "ctrl+end") ||
      matchesKey(data, "end")
    ) {
      this.jumpToLatest();
      return;
    }

    if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c") || matchesKey(data, "q")) {
      this.closed = true;
      this.done(undefined);
      return;
    }

    // Two-press confirm kill while running, matching pi-subagents's `x stop`.
    if (matchesKey(data, "x")) {
      if (this.canKill()) {
        if (this.killArmed) {
          this.killArmed = false;
          this.onKill?.(this.taskId);
        } else {
          this.killArmed = true;
        }
        this.tui.requestRender();
      }
      return;
    }

    if (this.killArmed) {
      this.killArmed = false;
    }

    const scrollUp =
      this.matchesBinding(data, "tui.select.up", "up") || matchesKey(data, "k");
    const scrollDown =
      this.matchesBinding(data, "tui.select.down", "down") || matchesKey(data, "j");
    const pageUp =
      this.matchesBinding(data, "tui.select.pageUp", "pageUp") || matchesKey(data, "shift+up");
    const pageDown =
      this.matchesBinding(data, "tui.select.pageDown", "pageDown") ||
      matchesKey(data, "shift+down");
    const scrollTop =
      this.matchesBinding(data, "tui.altScreen.top", "home") || matchesKey(data, "home");

    const totalLines = this.buildContentLines(this.lastInnerW).length;
    const viewportHeight = this.viewportHeight();

    if (this.fullscreen) {
      this.scrollView.updateLayout(totalLines, viewportHeight, () => {
        if (!this.closed) this.tui.requestRender();
      });
      if (scrollUp) this.scrollView.scrollBy(-1);
      else if (scrollDown) this.scrollView.scrollBy(1);
      else if (pageUp) this.scrollView.scrollBy(-viewportHeight);
      else if (pageDown) this.scrollView.scrollBy(viewportHeight);
      else if (scrollTop) this.scrollView.scrollToStart();
      if (this.scrollView.isFollowingEnd) this.newLines = 0;
      this.tui.requestRender();
      return;
    }

    const maxScroll = Math.max(0, totalLines - viewportHeight);
    if (scrollUp) {
      this.scrollOffset = Math.max(0, this.scrollOffset - 1);
      this.autoScroll = this.scrollOffset >= maxScroll;
    } else if (scrollDown) {
      this.scrollOffset = Math.min(maxScroll, this.scrollOffset + 1);
      this.autoScroll = this.scrollOffset >= maxScroll;
    } else if (pageUp) {
      this.scrollOffset = Math.max(0, this.scrollOffset - viewportHeight);
      this.autoScroll = false;
    } else if (pageDown) {
      this.scrollOffset = Math.min(maxScroll, this.scrollOffset + viewportHeight);
      this.autoScroll = this.scrollOffset >= maxScroll;
    } else if (scrollTop) {
      this.scrollOffset = 0;
      this.autoScroll = false;
    }
    if (this.autoScroll) this.newLines = 0;
    this.tui.requestRender();
  }

  handleMouse(event: TuiMouseEvent): TuiMouseEventResult {
    if (!this.fullscreen) return { handled: false };
    if (this.closed || !this.viewport) return { handled: true, render: false };

    const view = this.viewport;
    const onScrollbar =
      this.scrollView.scrollbar !== "hidden" &&
      event.x >= view.width - SCROLLBAR_WIDTH &&
      event.x < view.width &&
      event.y >= view.top &&
      event.y < view.top + view.height;

    if (event.type === "move") {
      this.scrollView.setScrollbarActive(onScrollbar);
      return { handled: true, render: false };
    }
    if (event.type === "wheel") {
      this.killArmed = false;
      this.scrollView.scrollBy(event.wheelDelta ?? 0);
      if (this.scrollView.isFollowingEnd) this.newLines = 0;
      return { handled: true, render: true };
    }
    if (event.type === "release") {
      const wasDragging = this.scrollbarGrabOffset !== undefined;
      this.scrollbarGrabOffset = undefined;
      this.scrollView.setScrollbarActive(onScrollbar);
      return { handled: true, render: wasDragging };
    }
    if (event.type === "drag" && this.scrollbarGrabOffset !== undefined) {
      const travel = view.height - view.thumbHeight;
      const position = Math.max(0, Math.min(travel, event.y - view.top - this.scrollbarGrabOffset));
      this.scrollView.scrollTo(
        travel > 0 ? Math.round((position / travel) * view.maxScroll) : 0,
      );
      if (this.scrollView.isFollowingEnd) this.newLines = 0;
      return { handled: true, render: true };
    }
    if (event.type === "press" && event.button === "left") {
      this.scrollbarGrabOffset = undefined;
      this.scrollView.setScrollbarActive(onScrollbar);
      if (
        this.latestTarget &&
        event.y === this.latestTarget.row &&
        event.x >= this.latestTarget.start &&
        event.x < this.latestTarget.end
      ) {
        this.jumpToLatest();
        return { handled: true, render: true };
      }
      if (event.y === this.tui.terminal.rows - 1) {
        const target = this.footerTargets.find((t) => event.x >= t.start && event.x < t.end);
        if (target) {
          this.handleInput(target.key);
          return { handled: true, render: true };
        }
      }
      this.killArmed = false;
      if (onScrollbar && view.maxScroll > 0) {
        const y = event.y - view.top;
        if (y >= view.thumbTop && y < view.thumbTop + view.thumbHeight) {
          this.scrollbarGrabOffset = y - view.thumbTop;
          return { handled: true, capture: true, render: true };
        }
        this.scrollView.scrollBy(y < view.thumbTop ? -view.height : view.height);
        this.scrollbarGrabOffset = Math.floor(view.thumbHeight / 2);
        return { handled: true, capture: true, render: true };
      }
      return { handled: true, render: true };
    }
    return { handled: true, render: false };
  }

  render(width: number): string[] {
    this.footerTargets = [];
    this.latestTarget = undefined;
    this.viewport = undefined;

    const rows = Math.max(0, this.tui.terminal.rows);
    if (!this.fullscreen && width < 6) return [];
    if (width <= SCROLLBAR_WIDTH + 1) {
      return Array.from({ length: rows }, () => " ".repeat(Math.max(0, width)));
    }

    const th = this.theme;
    const innerW = this.fullscreen ? this.scrollView.getContentWidth(width - 1) : width - 4;
    this.lastInnerW = Math.max(1, innerW);

    const lines: string[] = [];
    const footerActions: { label: string; key: string }[] = [];

    const pad = (s: string, len: number): string => {
      const vis = visibleWidth(s);
      return s + " ".repeat(Math.max(0, len - vis));
    };
    const row = (content: string, scrollbar?: string): string => {
      if (this.fullscreen) {
        const contentWidth = Math.max(0, width - 1 - (scrollbar ? SCROLLBAR_WIDTH : 0));
        return (
          " " +
          truncateToWidth(content, contentWidth, scrollbar ? "" : "...", true) +
          (scrollbar ?? "")
        );
      }
      return (
        th.fg("border", "│") +
        " " +
        truncateToWidth(pad(content, innerW), innerW, "...", true) +
        " " +
        th.fg("border", "│")
      );
    };

    const hrTop = th.fg("border", `╭${"─".repeat(Math.max(0, width - 2))}╮`);
    const hrBot = th.fg("border", `╰${"─".repeat(Math.max(0, width - 2))}╯`);
    const hrMid = row(th.fg("dim", "─".repeat(Math.max(0, innerW))));

    if (!this.fullscreen) lines.push(hrTop);

    const summary = this.manager.getSummary(this.taskId);
    if (summary) {
      const icon = renderStatusIcon(summary.status, th);
      const elapsed = formatElapsedCompact((summary.endedAt ?? Date.now()) - summary.startedAt);
      const statusPart =
        summary.status === "running"
          ? `${elapsed} (running)`
          : summary.status === "completed"
            ? `${elapsed} · exit 0`
            : summary.status === "failed"
              ? `${elapsed} · exit ${summary.exitCode ?? "?"}`
              : summary.status === "timed_out"
                ? `${elapsed} · timed out`
                : `${elapsed} · ${summary.status}`;

      const statsParts: string[] = [];
      if (summary.pid !== undefined) statsParts.push(`pid ${summary.pid}`);
      statsParts.push(statusPart);
      if (summary.totalLines > 0) {
        statsParts.push(
          `${summary.totalLines} line${summary.totalLines === 1 ? "" : "s"} (${formatBytes(summary.totalBytes)})`,
        );
      }

      const cmdOneLine = summary.command.replace(/\s+/g, " ").trim();
      lines.push(
        row(
          `${icon} ${boldText(th, summary.id)}  ${th.fg("muted", cmdOneLine)} ${th.fg("dim", "·")} ${th.fg("dim", statsParts.join(" · "))}`,
        ),
      );

      const metaParts = [summary.cwd];
      if (summary.logPath) metaParts.push(summary.logPath);
      lines.push(row(th.fg("dim", `  ↳ ${metaParts.join(" · ")}`)));
    } else {
      lines.push(row(`${th.fg("dim", "○")} ${boldText(th, this.taskId)}  ${th.fg("dim", "(task unavailable)")}`));
      lines.push(row(""));
    }

    lines.push(hrMid);

    // Content area
    const contentLines = this.fullscreen
      ? this.scrollView.render(width - 1)
      : this.buildContentLines(innerW);
    const viewportHeight = this.viewportHeight();
    const maxScroll = Math.max(0, contentLines.length - viewportHeight);

    if (this.fullscreen) {
      this.scrollView.updateLayout(contentLines.length, viewportHeight, () => {
        if (!this.closed) this.tui.requestRender();
      });
      if (this.scrollView.isFollowingEnd) this.newLines = 0;
    } else if (this.autoScroll) {
      this.scrollOffset = maxScroll;
      this.newLines = 0;
    }

    const visibleStart = this.fullscreen
      ? this.scrollView.scrollTop
      : Math.min(this.scrollOffset, maxScroll);
    const visible = contentLines.slice(visibleStart, visibleStart + viewportHeight);

    const thumbHeight = Math.min(
      viewportHeight,
      Math.max(2, Math.round((viewportHeight * viewportHeight) / Math.max(1, contentLines.length))),
    );
    const thumbTop =
      maxScroll > 0 ? Math.round((visibleStart / maxScroll) * (viewportHeight - thumbHeight)) : 0;
    this.viewport = {
      width,
      top: lines.length,
      height: viewportHeight,
      maxScroll,
      thumbTop,
      thumbHeight,
    };

    for (let i = 0; i < viewportHeight; i++) {
      let scrollbar: string | undefined;
      if (this.scrollView.isScrollbarVisible) {
        const onThumb = i >= thumbTop && i < thumbTop + thumbHeight;
        scrollbar = onThumb
          ? th.fg("scrollbarThumb", this.scrollView.isScrollbarActive ? "█" : "┃")
          : th.fg("scrollbarTrack", "│");
      }
      lines.push(row(visible[i] ?? "", scrollbar));
    }

    // Bottom divider with centered jump-to-latest indicator when scrolled away in fullscreen.
    if (
      this.fullscreen &&
      !this.scrollView.isFollowingEnd &&
      maxScroll > 0 &&
      rows >= this.chromeLines()
    ) {
      const text =
        this.newLines > 0
          ? `${this.newLines} new line${this.newLines === 1 ? "" : "s"}`
          : "Jump to latest output";
      const label = truncateToWidth(`[ ↓ ${text} · ${this.jumpToLatestLabel()} ]`, innerW, "…");
      const labelWidth = visibleWidth(label);
      const padding = Math.max(0, Math.floor((innerW - labelWidth) / 2));
      this.latestTarget = {
        row: lines.length,
        start: padding + 1,
        end: padding + 1 + labelWidth,
      };
      lines.push(
        row(
          th.fg("dim", "─".repeat(padding)) +
            th.fg("accent", label) +
            th.fg("dim", "─".repeat(Math.max(0, innerW - padding - labelWidth))),
        ),
      );
    } else {
      lines.push(hrMid);
    }

    // Footer
    const sep = th.fg("dim", " · ");
    const following = this.fullscreen ? this.scrollView.isFollowingEnd : this.autoScroll;
    if (this.canKill()) {
      footerActions.push({
        label: this.killArmed ? "x again to KILL" : "x kill",
        key: "x",
      });
    }
    const actionStrings = footerActions.map((a) =>
      th.fg(a.key === "x" && this.killArmed ? "error" : "dim", a.label),
    );
    if (this.isRunning()) {
      actionStrings.push(th.fg(following ? "accent" : "dim", following ? "following" : "paused"));
    }
    footerActions.push({ label: "Esc close", key: "\x1b" });

    const footerRight = th.fg("dim", "↑↓ scroll · PgUp/PgDn · End follow · Esc close");
    const scrollPct =
      contentLines.length <= viewportHeight
        ? "100%"
        : `${Math.min(100, Math.round(((visibleStart + viewportHeight) / contentLines.length) * 100))}%`;
    const count = th.fg("dim", `${contentLines.length} lines · ${scrollPct}`);
    const withCount = [count, ...actionStrings].join(sep);
    const footerLeft =
      visibleWidth(withCount) + visibleWidth(footerRight) + 1 <= innerW
        ? withCount
        : actionStrings.join(sep);
    const footerGap = Math.max(1, innerW - visibleWidth(footerLeft) - visibleWidth(footerRight));
    lines.push(row(footerLeft + " ".repeat(footerGap) + footerRight));

    if (!this.fullscreen) {
      lines.push(hrBot);
      return lines;
    }

    const footer = lines.pop() ?? row("");
    const output = rows > 0 ? [...lines.slice(0, rows - 1), footer] : [];
    const footerText = stripTerminalSequences(footer);
    for (const action of footerActions) {
      const idx = footerText.indexOf(action.label);
      if (idx < 0) continue;
      const start = visibleWidth(footerText.slice(0, idx));
      this.footerTargets.push({
        start,
        end: start + visibleWidth(action.label),
        key: action.key,
      });
    }
    return output;
  }

  invalidate(): void {
    this.contentCache = undefined;
  }

  dispose(): void {
    this.closed = true;
    this.stopClockTimer();
    if (this.renderTimer) {
      clearTimeout(this.renderTimer);
      this.renderTimer = undefined;
    }
    this.scrollView.setScrollbar("hidden");
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  private chromeLines(): number {
    return CHROME_LINES_BASE - (this.fullscreen ? 2 : 0);
  }

  private viewportHeight(): number {
    const termRows = this.tui.terminal.rows;
    if (this.fullscreen) return Math.max(0, termRows - this.chromeLines());
    const maxRows = Math.floor((termRows * VIEWPORT_HEIGHT_PCT) / 100);
    return Math.max(MIN_VIEWPORT, maxRows - this.chromeLines());
  }

  private buildContentLines(width: number): string[] {
    if (width <= 0) return [];
    const entry = this.manager.getStatus(this.taskId);
    if (!entry) {
      return [this.theme.fg("dim", "(background task not found)")];
    }

    const { summary, tail, version } = entry;
    if (
      this.contentCache &&
      this.contentCache.version === version &&
      this.contentCache.status === summary.status &&
      this.contentCache.width === width
    ) {
      return this.contentCache.lines;
    }

    const th = this.theme;
    const lines: string[] = [];

    if (tail.truncated) {
      const startLine = Math.max(1, tail.totalLines - tail.outputLines + 1);
      lines.push(
        truncateToWidth(
          th.fg(
            "dim",
            `[Showing lines ${startLine}-${tail.totalLines} of ${tail.totalLines} (${formatBytes(tail.totalBytes)} total) · Full log: ${summary.logPath}]`,
          ),
          width,
        ),
      );
      lines.push("");
    }

    const rawLines = sanitizeOutputLines(tail.content);
    if (rawLines.length === 0) {
      lines.push(
        th.fg("dim", summary.status === "running" ? "(waiting for output…)" : "(no output)"),
      );
    } else {
      for (const rawLine of rawLines) {
        if (rawLine === "") {
          lines.push("");
          continue;
        }
        const wrapped = wrapTextWithAnsi(rawLine, width);
        for (const wLine of wrapped) {
          lines.push(visibleWidth(wLine) > width ? truncateToWidth(wLine, width) : wLine);
        }
      }
    }

    // Live indicator or completion banner at the end of output.
    lines.push("");
    if (summary.status === "running") {
      lines.push(truncateToWidth(th.fg("accent", "▍ ") + th.fg("dim", "running…"), width));
    } else if (summary.status === "completed") {
      lines.push(
        truncateToWidth(
          th.fg("success", `✓ Exited with code 0 (${summary.wallTimeSeconds}s)`),
          width,
        ),
      );
    } else if (summary.status === "failed") {
      lines.push(
        truncateToWidth(
          th.fg("error", `✗ Exited with code ${summary.exitCode ?? "?"} (${summary.wallTimeSeconds}s)`),
          width,
        ),
      );
    } else if (summary.status === "timed_out") {
      lines.push(
        truncateToWidth(th.fg("error", `✗ Timed out (${summary.wallTimeSeconds}s)`), width),
      );
    } else if (summary.status === "killed") {
      lines.push(
        truncateToWidth(th.fg("warning", `■ Killed (${summary.wallTimeSeconds}s)`), width),
      );
    } else {
      lines.push(
        truncateToWidth(th.fg("error", `✗ Error (${summary.wallTimeSeconds}s)`), width),
      );
    }

    this.contentCache = { version, status: summary.status, width, lines };
    return lines;
  }
}
