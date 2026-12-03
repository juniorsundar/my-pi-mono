import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import type { Component } from "@earendil-works/pi-tui";
import { spawnSubagent, listAvailableAgents } from "./spawner.js";
import { isToolBlock, type ActivityFeedOutput } from "./activity-feed-formatter.js";
import { renderActivityFeed } from "./activity-feed-renderer.js";
import { BUNDLED_AGENTS_DIR, parseAgentDefinitionFile } from "./agent-definition-parser.js";
import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { homedir } from "os";
import { fileURLToPath } from "url";
import { loadSubagentsEnabled } from "./config.js";

const DEFAULT_AGENTS_DIR = join(homedir(), ".pi", "agent", "agents");
const ORCHESTRATION_GUIDELINES_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "subagent-orchestration.md",
);
const modelContextWindowCache = new Map<string, number | undefined>();

type CommandToken = {
  value: string;
  start: number;
  end: number;
  quoted: boolean;
};

type ParsedSubagentCommand = {
  agentType: string;
  prompt: string;
  model?: string;
  thinking?: string;
};

/** Tokenize command arguments while retaining source spans and quote intent. */
function tokenizeCommandArgs(input: string): CommandToken[] {
  const tokens: CommandToken[] = [];
  let index = 0;

  while (index < input.length) {
    while (/\s/.test(input[index] ?? "")) index++;
    if (index >= input.length) break;

    const start = index;
    let value = "";
    let quote: "'" | '"' | undefined;
    let quoted = false;

    while (index < input.length) {
      const char = input[index];
      if (quote) {
        if (char === quote) {
          quote = undefined;
          quoted = true;
          index++;
        } else if (char === "\\" && quote === '"' && index + 1 < input.length) {
          value += input[index + 1];
          index += 2;
        } else {
          value += char;
          index++;
        }
      } else if (char === "'" || char === '"') {
        quote = char;
        quoted = true;
        index++;
      } else if (char === "\\" && index + 1 < input.length) {
        value += input[index + 1];
        index += 2;
      } else if (/\s/.test(char)) {
        break;
      } else {
        value += char;
        index++;
      }
    }

    if (quote) throw new Error("Unterminated quote in /subagent arguments");
    tokens.push({ value, start, end: index, quoted });
  }

  return tokens;
}

/** Parse /subagent arguments, preserving prompt spacing and quoted literals. */
function parseSubagentCommand(input: string): ParsedSubagentCommand | undefined {
  const tokens = tokenizeCommandArgs(input);
  if (tokens.length < 2 || !tokens[0].value) return undefined;

  const excluded = new Set<number>([0]);
  let model: string | undefined;
  let thinking: string | undefined;
  let optionsEnded = false;

  for (let index = 1; index < tokens.length; index++) {
    const token = tokens[index];
    if (!optionsEnded && !token.quoted && token.value === "--") {
      excluded.add(index);
      optionsEnded = true;
      continue;
    }
    if (optionsEnded || token.quoted) continue;

    const option = token.value === "--model"
      ? "model"
      : token.value === "--thinking"
        ? "thinking"
        : undefined;
    if (!option) continue;

    const valueToken = tokens[index + 1];
    if (!valueToken) throw new Error(`Missing value for ${token.value}`);
    excluded.add(index);
    excluded.add(index + 1);
    if (option === "model") model = valueToken.value;
    else thinking = valueToken.value;
    index++;
  }

  const promptIndexes = tokens
    .map((_token, index) => index)
    .filter((index) => !excluded.has(index));
  if (promptIndexes.length === 0) return undefined;

  let prompt = tokens[promptIndexes[0]].value;
  for (let position = 1; position < promptIndexes.length; position++) {
    const previousIndex = promptIndexes[position - 1];
    const currentIndex = promptIndexes[position];
    const separator = currentIndex === previousIndex + 1
      ? input.slice(tokens[previousIndex].end, tokens[currentIndex].start)
      : " ";
    prompt += separator + tokens[currentIndex].value;
  }

  return {
    agentType: tokens[0].value,
    prompt,
    ...(model !== undefined ? { model } : {}),
    ...(thinking !== undefined ? { thinking } : {}),
  };
}

export interface SubagentEntryPointOptions {
  /** Later dirs override earlier ones. Default: bundled agents, then ~/.pi/agent/agents. */
  agentsDir?: string | string[];
  /** Override the `subagents.enabled` setting (tests). */
  enabled?: boolean;
}

/** Resolve the model for a subagent call: args.model override > agent definition > undefined */
export function resolveModel(
  agentType: string,
  args: Record<string, unknown>,
  agentsDir: string | string[],
): string | undefined {
  let model = args.model as string | undefined;
  if (!model) {
    try {
      const def = parseAgentDefinitionFile(agentType, agentsDir);
      model = def.model;
    } catch {
      // Agent definition may not exist — degrade gracefully
    }
  }
  return model;
}

interface LiveHeaderState {
  usage?: ActivityFeedOutput["usage"];
  toolCount?: number;
  contextWindow?: number;
}

/** Format the two-line static tool call header. */
export function formatCallHeader(
  agentType: string,
  model: string | undefined,
  executionStarted: boolean,
  theme: { bold: (text: string) => string; fg: (color: string, text: string) => string },
  liveState: LiveHeaderState = {},
): string {
  let line1 = theme.bold(agentType);
  if (model) {
    line1 += "  " + theme.fg("muted", model);
  }

  const liveLine = formatLiveHeaderLine(liveState);
  const line2 = liveLine
    ? theme.fg("dim", liveLine)
    : !executionStarted
      ? theme.fg("dim", "pending...")
      : theme.fg("dim", "running...");

  return `${line1}\n${line2}`;
}

function formatLiveHeaderLine(state: LiveHeaderState): string | undefined {
  if (!state.usage) return undefined;

  const tokenCount =
    (state.usage.input ?? 0) +
    (state.usage.output ?? 0) +
    (state.usage.cacheRead ?? 0) +
    (state.usage.cacheWrite ?? 0);
  const tokenText = typeof state.contextWindow === "number"
    ? `${formatTokenNumber(tokenCount)}/${formatTokenNumber(state.contextWindow)} tokens`
    : `${formatTokenNumber(tokenCount)} tokens`;
  const parts = [tokenText];
  if (typeof state.toolCount === "number") {
    parts.push(`${state.toolCount} ${state.toolCount === 1 ? "tool" : "tools"} run`);
  }
  return parts.join(" · ");
}

function formatTokenNumber(value: number): string {
  if (value >= 1_000_000) return `${formatCompact(value / 1_000_000)}M`;
  if (value >= 1_000) return `${formatCompact(value / 1_000)}K`;
  return String(value);
}

function formatCompact(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
}

function resolveModelContextWindow(model: string | undefined, agentsDir: string, cwd: string | undefined): number | undefined {
  if (!model) return undefined;
  const cacheKey = `${model}\0${agentsDir}\0${cwd ?? ""}`;
  if (modelContextWindowCache.has(cacheKey)) {
    return modelContextWindowCache.get(cacheKey);
  }

  let contextWindow: number | undefined;
  for (const path of [
    join(agentsDir, "models.json"),
    join(dirname(agentsDir), "models.json"),
    ...(cwd ? [join(cwd, "models.json")] : []),
  ]) {
    try {
      if (!existsSync(path)) continue;
      const config = JSON.parse(readFileSync(path, "utf-8"));
      const providers = config?.providers;
      if (!providers || typeof providers !== "object") continue;
      for (const provider of Object.values(providers) as any[]) {
        const models = Array.isArray(provider?.models) ? provider.models : [];
        const found = models.find((entry: any) => entry?.id === model);
        if (typeof found?.contextWindow === "number") {
          contextWindow = found.contextWindow;
          break;
        }
      }
      if (typeof contextWindow === "number") break;
    } catch {
      // Unreadable or invalid model metadata — try the next known location.
    }
  }

  modelContextWindowCache.set(cacheKey, contextWindow);
  return contextWindow;
}

function sameUsage(a: ActivityFeedOutput["usage"] | undefined, b: ActivityFeedOutput["usage"] | undefined): boolean {
  return a?.input === b?.input &&
    a?.output === b?.output &&
    a?.cacheRead === b?.cacheRead &&
    a?.cacheWrite === b?.cacheWrite;
}

function scheduleDeferredInvalidate(context: any): void {
  const state = context.state ?? (context.state = {});
  if (state.invalidateScheduled) return;
  state.invalidateScheduled = true;
  queueMicrotask(() => {
    state.invalidateScheduled = false;
    context.invalidate();
  });
}

function pendantProgressStep(
  agent: string,
  task: string,
  feed?: ActivityFeedOutput,
  model?: string,
  thinking?: string,
) {
  const tools = feed?.expanded.lines.filter((line) => line.type === "tool") ?? [];
  const currentTool = [...tools].reverse().find((line) => line.status === "started");
  return {
    agent,
    task,
    label: task,
    status: "running",
    ...(model ? { model } : {}),
    ...(thinking ? { thinking } : {}),
    ...(currentTool?.toolName ? { currentTool: currentTool.toolName } : {}),
    recentTools: tools.slice(-5).map((line) => line.toolName ?? line.text),
    toolCount: tools.length,
  };
}

function buildToolDescription(agentsDir: string | string[]): string {
  const agents = listAvailableAgents(agentsDir);
  if (agents.length === 0) {
    return "Delegate work to a subagent. Available agent types: (none found).";
  }

  const entries = agents.map((name) => {
    try {
      const def = parseAgentDefinitionFile(name, agentsDir);
      const desc = typeof def.description === "string" ? def.description.trim() : undefined;
      return desc ? `- ${name}: ${desc}` : `- ${name}`;
    } catch {
      return `- ${name}`;
    }
  });

  return `Delegate work to a subagent. Available agent types:\n${entries.join("\n")}`;
}

/** Format wall-clock duration in milliseconds to a human-readable string (e.g. "12.3s"). */
function formatDuration(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Format a number with locale-aware comma separators (e.g. 4231 → "4,231"). */
function formatCommaNumber(n: number): string {
  return n.toLocaleString("en-US");
}

/** Build the metadata block shown in the expanded final render. */
function formatMetadataBlock(
  details: { agentId: string; agentType?: string; model?: string; duration: number; usage?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number } },
  theme: { bold: (text: string) => string; fg: (color: string, text: string) => string },
): string {
  const lines: string[] = [];

  // Agent line: "type (id: suffix)" — agent type bold, id suffix muted
  const idSuffix = details.agentId.includes("-")
    ? details.agentId.slice(details.agentId.indexOf("-") + 1)
    : details.agentId;
  const agentTypeDisplay = details.agentType ?? details.agentId;
  lines.push(theme.bold(agentTypeDisplay) + theme.fg("muted", ` (id: ${idSuffix})`));

  // Model line (muted)
  if (details.model) {
    lines.push(theme.fg("muted", `model: ${details.model}`));
  }

  // Duration line
  lines.push(theme.fg("muted", `duration: ${formatDuration(details.duration)}`));

  // Tokens line
  if (details.usage) {
    const parts: string[] = [];
    if (typeof details.usage.input === "number") {
      parts.push(`${formatCommaNumber(details.usage.input)} input`);
    }
    if (typeof details.usage.output === "number") {
      parts.push(`${formatCommaNumber(details.usage.output)} output`);
    }
    if (typeof details.usage.cacheRead === "number") {
      parts.push(`${formatCommaNumber(details.usage.cacheRead)} cache read`);
    }
    if (parts.length > 0) {
      lines.push(theme.fg("muted", `tokens: ${parts.join(" · ")}`));
    }
  }

  // Separator
  lines.push(theme.fg("dim", "─────────────────────────"));

  return lines.join("\n");
}

/** Load the subagent orchestration guidelines shipped with the extension. */
function loadOrchestrationGuidelines(): string {
  try {
    return readFileSync(ORCHESTRATION_GUIDELINES_PATH, "utf-8").trim();
  } catch {
    // Missing or unreadable guidelines file — degrade gracefully
    return "";
  }
}

export default function subagentEntryPoint(
  pi: ExtensionAPI,
  options?: SubagentEntryPointOptions,
) {
  // `subagents.enabled: false` in settings.json keeps the whole extension off.
  if (!(options?.enabled ?? loadSubagentsEnabled())) return;

  const agentsDir = options?.agentsDir ?? [BUNDLED_AGENTS_DIR, DEFAULT_AGENTS_DIR];
  // models.json sits beside the user's agents dir, the last one.
  const modelsDir = [agentsDir].flat().at(-1)!;

  // Append the orchestration guidelines to the system prompt, so subagent
  // delegation policy ships with the extension.
  const orchestrationGuidelines = loadOrchestrationGuidelines();
  if (orchestrationGuidelines) {
    pi.on("before_agent_start", (event) => {
      const options = event.systemPromptOptions as { sections?: Record<string, string> };
      if (options.sections) {
        options.sections["subagent-orchestration"] = orchestrationGuidelines;
        return undefined;
      }
      return {
        systemPrompt: `${event.systemPrompt}\n\n${orchestrationGuidelines}`,
      };
    });
  }

  pi.registerTool({
    name: "subagent",
    label: "Subagent",
    description: buildToolDescription(agentsDir),
    parameters: {
      type: "object",
      properties: {
        agent: {
          type: "string",
          description: "Type of subagent to spawn (scout, worker, etc.)",
        },
        task: {
          type: "string",
          description: "Task or prompt for the subagent",
        },
        model: {
          type: "string",
          description: "Optional model override for the subagent",
        },
        thinking: {
          type: "string",
          description: "Optional thinking level override for the subagent",
        },
      },
      required: ["agent", "task"],
      additionalProperties: false,
    },
    async execute(_toolCallId, params, signal, onUpdate, ctx) {
      const { agent, task, model, thinking } = params as {
        agent: string;
        task: string;
        model?: string;
        thinking?: string;
      };
      const startedAt = new Date().toISOString();

      try {
        const result = await spawnSubagent({
          agentType: agent,
          task,
          agentsDir,
          workDir: ctx.cwd,
          signal,
          onProgress: onUpdate
            ? (feed) => {
                try {
                  onUpdate({
                    content: [{ type: "text" as const, text: feed.collapsed.text || `Starting ${agent}…` }],
                    details: {
                      ...feed,
                      agent,
                      task,
                      state: "running",
                      progress: [pendantProgressStep(agent, task, feed, model, thinking)],
                    },
                  });
                } catch {
                  // Progress delivery is best-effort; ignore UI rendering errors
                }
              }
            : undefined,
          overrides: {
            ...(model ? { model } : {}),
            ...(thinking ? { thinking } : {}),
          },
        });

        const failed = result.status === "failed";
        const status = failed ? "failed" : "completed";
        return {
          content: [{ type: "text", text: result.output }],
          details: {
            agentId: result.agentId,
            agentType: result.agentType,
            agent,
            task,
            model: result.model,
            duration: result.duration,
            usage: result.usage,
            activityFeed: result.activityFeed,
            runId: result.agentId,
            state: status,
            ...(failed ? { error: result.output } : {}),
            startedAt,
            endedAt: new Date().toISOString(),
            progress: [{
              childId: result.agentId,
              ...pendantProgressStep(agent, task, result.activityFeed, result.model, thinking),
              status,
              ...(failed ? { error: result.output } : {}),
            }],
            results: [{
              childId: result.agentId,
              agent,
              status,
              model: result.model,
              duration: result.duration,
              ...(failed ? { error: result.output } : { finalOutput: result.output }),
            }],
          },
        };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: "text", text: message }],
          details: {
            error: message,
            agent,
            task,
            state: "failed",
            startedAt,
            endedAt: new Date().toISOString(),
            progress: [{ agent, task, label: task, status: "failed", error: message }],
          },
        };
      }
    },

    renderCall(args: Record<string, unknown>, theme: any, context: any): Component {
      const text: Text =
        context.lastComponent instanceof Text
          ? context.lastComponent
          : new Text("", 0, 0);

      const agentType = (args.agent as string) || "...";
      const model = resolveModel(agentType, args, agentsDir);
      const contextWindow = resolveModelContextWindow(model, modelsDir, context.cwd);
      const header = formatCallHeader(agentType, model, !!context.executionStarted, {
        bold: theme.bold.bind(theme),
        fg: theme.fg.bind(theme),
      }, { ...(context.state ?? {}), contextWindow });

      text.setText(header);
      return text;
    },

    renderResult(result: any, options: any, theme: any, context: any): Component {
      const text: Text =
        context.lastComponent instanceof Text
          ? context.lastComponent
          : new Text("", 0, 0);

      if (options?.isPartial) {
        const details = result?.details as ActivityFeedOutput | undefined;
        const usage = details?.usage;
        const toolCount = details?.expanded?.lines?.filter((line) => line.type === "tool").length;
        const state = context.state ?? (context.state = {});
        let changed = false;

        if (usage && !sameUsage(state.usage, usage)) {
          state.usage = usage;
          changed = true;
        }
        if (typeof toolCount === "number" && state.toolCount !== toolCount) {
          state.toolCount = toolCount;
          changed = true;
        }
        if (changed) {
          scheduleDeferredInvalidate(context);
        }

        // Spinner timer management
        const hasInProgressTool = details?.expanded?.lines?.some(
          (line) => isToolBlock(line) && line.status === "started",
        );
        if (hasInProgressTool && !state.spinnerTimer) {
          state.spinnerFrame ??= 0;
          state.spinnerTimer = setInterval(() => {
            state.spinnerFrame = (state.spinnerFrame + 1) % 4;
            context.invalidate();
          }, 80);
        } else if (!hasInProgressTool && state.spinnerTimer) {
          clearInterval(state.spinnerTimer);
          delete state.spinnerTimer;
          delete state.spinnerFrame;
        }
      }

      const outputText = Array.isArray(result?.content)
        ? result.content
            .filter((part: any) => part?.type === "text" && typeof part.text === "string")
            .map((part: any) => part.text)
            .join("\n")
        : "";

      if (options?.isPartial && result?.details?.collapsed && result?.details?.expanded) {
        return renderActivityFeed(
          result.details as ActivityFeedOutput,
          Boolean(options?.expanded),
          {
            bold: typeof theme.bold === "function" ? theme.bold.bind(theme) : (value: string) => value,
            fg: theme.fg.bind(theme),
          },
          context.state?.spinnerFrame,
        );
      }

      // For final (non-partial) results, clear spinner timer, then render metadata block + separator + output
      if (!options?.isPartial) {
        // Clear spinner timer on final render
        const state = context.state ?? (context.state = {});
        if (state.spinnerTimer) {
          clearInterval(state.spinnerTimer);
          delete state.spinnerTimer;
          delete state.spinnerFrame;
        }
      }

      if (!options?.isPartial && result?.details && typeof result.details.duration === "number") {
        const themeFns = {
          bold: typeof theme.bold === "function" ? theme.bold.bind(theme) : (value: string) => value,
          fg: theme.fg.bind(theme),
        };
        const metadataBlock = formatMetadataBlock(result.details, themeFns);

        const feed = result.details.activityFeed;
        const feedValid = feed && typeof feed === "object" && "expanded" in feed && "collapsed" in feed;
        if (options?.expanded && feedValid) {
          const container = new Container();
          container.addChild(new Text(metadataBlock, 0, 0));
          container.addChild(renderActivityFeed(feed as ActivityFeedOutput, true, themeFns));
          container.addChild(new Text(theme.fg("dim", "─────────────────────────"), 0, 0));
          container.addChild(new Text(outputText, 0, 0));
          return container;
        }

        text.setText(`${metadataBlock}
${outputText}`);
      } else {
        text.setText(outputText);
      }
      return text;
    },
  });

  // User-facing slash command — drives the main agent to call the `subagent`
  // tool itself (mirroring /deep-research), so the existing tool-row renderer
  // shows live turns/tool calls — the same rich UI the agent gets when it
  // spawns a subagent directly. Reference counts scope the guardrail to each
  // session and keep it active until all overlapping driven turns finish.
  const drivenTurnsBySession = new Map<string, number>();
  pi.on("tool_call", (event, ctx) => {
    const sessionId = ctx.sessionManager.getSessionId();
    if ((drivenTurnsBySession.get(sessionId) ?? 0) > 0 && event.toolName !== "subagent") {
      return {
        block: true,
        reason:
          "/subagent is driving this turn — only the subagent tool is allowed",
      };
    }
    return undefined;
  });

  pi.registerCommand("subagent", {
    description:
      "Spawn a subagent: /subagent <agent_type> <prompt> [--model NAME] [--thinking LEVEL]",
    handler: async (args, ctx) => {
      const trimmed = (args ?? "").trim();
      if (!trimmed) {
        ctx.ui.notify(
          "Usage: /subagent <agent_type> <prompt> [--model NAME] [--thinking LEVEL]",
          "warning",
        );
        const agents = listAvailableAgents(agentsDir);
        if (agents.length > 0) {
          ctx.ui.notify(
            `Available agent types: ${agents.join(", ")}`,
            "info",
          );
        }
        return;
      }

      let parsed: ParsedSubagentCommand | undefined;
      try {
        parsed = parseSubagentCommand(trimmed);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        ctx.ui.notify(message, "error");
        return;
      }

      if (!parsed?.prompt) {
        ctx.ui.notify(
          "Usage: /subagent <agent_type> <prompt> [--model NAME] [--thinking LEVEL]",
          "warning",
        );
        return;
      }

      const { agentType, prompt, model, thinking } = parsed;

      // Drive the main agent to call the `subagent` tool itself, so the
      // existing tool-row renderer shows live turns/tool calls (the same rich
      // UI the agent gets when it spawns a subagent directly). Mirrors the
      // /deep-research command pattern: sendUserMessage + waitForIdle.
      ctx.ui.notify(`Spawning subagent: ${agentType}`, "info");
      const overridesClause =
        (model !== undefined ? `, model=${JSON.stringify(model)}` : "") +
        (thinking !== undefined ? `, thinking=${JSON.stringify(thinking)}` : "");
      const instruction =
        `Call the \`subagent\` tool now with exactly these params and nothing else: ` +
        `agent=${JSON.stringify(agentType)}, task=${JSON.stringify(prompt)}` +
        overridesClause +
        `. Do not add commentary or call any other tool.`;
      const sessionId = ctx.sessionManager.getSessionId();
      drivenTurnsBySession.set(
        sessionId,
        (drivenTurnsBySession.get(sessionId) ?? 0) + 1,
      );
      try {
        await pi.sendUserMessage(instruction, { deliverAs: "followUp" });
        await ctx.waitForIdle();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        ctx.ui.notify(`Subagent failed: ${message}`, "error");
      } finally {
        const remaining = (drivenTurnsBySession.get(sessionId) ?? 1) - 1;
        if (remaining > 0) drivenTurnsBySession.set(sessionId, remaining);
        else drivenTurnsBySession.delete(sessionId);
      }
    },
  });
}
