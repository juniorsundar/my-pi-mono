import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createHerdr, type Herdr } from "./herdr.js";

export interface HerdrExtensionOptions {
  /** The current session's hc terminal (HC_TERMINAL_ID); empty means not inside herdr. */
  terminalId?: string;
  /** The herdr library to query `hc --skill`; tests pass a fake. */
  herdr?: Herdr;
  /** Directory where the generated `hc/SKILL.md` is cached; defaults to `<agentDir>/cache/herdr`. */
  cacheDir?: string;
}

const HC_SKILL_FRONTMATTER = [
  "---",
  "name: hc",
  "description: Manage persistent terminals, background processes, interactive agents, and remote machines with herdr-core's `hc` CLI. Use when running, inspecting, messaging, waiting on, or cleaning up `hc` terminals or remote `hc` machines.",
  "---",
].join("\n");

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** Ensure `hc --skill` output has Agent Skills frontmatter so pi loads it as `/skill:hc`. */
export function formatHcSkill(raw: string): string {
  const body = raw.trim();
  const frontmatter = FRONTMATTER_RE.exec(body)?.[1];
  if (frontmatter && /^\s*description\s*:\s*\S/m.test(frontmatter)) {
    return `${body}\n`;
  }
  return `${HC_SKILL_FRONTMATTER}\n\n${body}\n`;
}

function writeSkillFile(filePath: string, content: string): boolean {
  try {
    if (readFileSync(filePath, "utf8") === content) return true;
  } catch {
    // missing or unreadable; write fresh
  }
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(tmpPath, content, "utf8");
    renameSync(tmpPath, filePath);
    return true;
  } catch {
    try {
      rmSync(tmpPath, { force: true });
    } catch {
      // best effort cleanup
    }
    return false;
  }
}

export default function herdrExtension(pi: ExtensionAPI, options: HerdrExtensionOptions = {}) {
  const terminalId = options.terminalId ?? process.env.HC_TERMINAL_ID ?? "";
  if (!terminalId) return;

  const herdr = options.herdr ?? createHerdr(pi.exec);
  const cacheDir = options.cacheDir ?? join(getAgentDir(), "cache", "herdr");
  const skillFile = join(cacheDir, "hc", "SKILL.md");

  pi.on("resources_discover", async () => {
    const raw = await herdr.skill();
    if (!raw) return undefined;
    if (!writeSkillFile(skillFile, formatHcSkill(raw))) return undefined;
    return { skillPaths: [skillFile] };
  });
}
