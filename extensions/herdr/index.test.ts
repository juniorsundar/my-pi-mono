import { loadSkills, type ExtensionAPI, type ResourcesDiscoverEvent, type ResourcesDiscoverResult } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFakeHerdr } from "./fake-herdr.js";
import herdrExtension, { formatHcSkill } from "./index.js";

const temps: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "herdr-ext-test-"));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

type DiscoverHandler = (
  event: ResourcesDiscoverEvent,
  ctx: unknown,
) => Promise<ResourcesDiscoverResult | undefined | void> | ResourcesDiscoverResult | undefined | void;

function fakePi() {
  const handlers = new Map<string, DiscoverHandler[]>();
  const pi = {
    on: vi.fn((event: string, handler: DiscoverHandler) => {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
      return () => {};
    }),
    exec: vi.fn(),
  };
  const discover = async (reason: "startup" | "reload" = "startup") => {
    const [handler] = handlers.get("resources_discover") ?? [];
    if (!handler) return undefined;
    return await handler({ type: "resources_discover", cwd: "/repo", reason }, {});
  };
  return { pi: pi as unknown as ExtensionAPI, on: pi.on, handlers, discover };
}

describe("herdr extension", () => {
  it("does nothing outside herdr (HC_TERMINAL_ID unset)", () => {
    vi.stubEnv("HC_TERMINAL_ID", "");
    const { pi, on } = fakePi();
    const fake = createFakeHerdr();
    fake.skillText = "# hc manual";

    herdrExtension(pi, { herdr: fake.herdr, cacheDir: tempDir() });

    expect(on).not.toHaveBeenCalled();
    expect(fake.calls).toEqual([]);
  });

  it("loads hc --skill via resources_discover inside herdr as a valid pi skill", async () => {
    vi.stubEnv("HC_TERMINAL_ID", "t1");
    const cacheDir = tempDir();
    const { pi, discover } = fakePi();
    const fake = createFakeHerdr();
    fake.skillText = "# hc manual (herdr-core)\n\nUse `hc run` to start terminals.";

    herdrExtension(pi, { herdr: fake.herdr, cacheDir });

    const result = await discover("startup");
    const expectedPath = join(cacheDir, "hc", "SKILL.md");
    expect(result).toEqual({ skillPaths: [expectedPath] });
    expect(fake.callsOf("skill")).toHaveLength(1);

    const content = readFileSync(expectedPath, "utf8");
    expect(content).toContain("name: hc");
    expect(content).toContain("# hc manual (herdr-core)");

    // Verify pi's own skill loader accepts the generated file with zero warnings/errors.
    const loaded = loadSkills({
      cwd: cacheDir,
      agentDir: cacheDir,
      skillPaths: result!.skillPaths!,
      includeDefaults: false,
    });
    expect(loaded.diagnostics).toEqual([]);
    expect(loaded.skills).toHaveLength(1);
    expect(loaded.skills[0]).toMatchObject({
      name: "hc",
      filePath: expectedPath,
      disableModelInvocation: false,
    });
    expect(loaded.skills[0].description.length).toBeGreaterThan(0);
  });

  it("refreshes the cached SKILL.md on reload when hc --skill changes", async () => {
    const cacheDir = tempDir();
    const { pi, discover } = fakePi();
    const fake = createFakeHerdr();
    fake.skillText = "# hc v1";

    herdrExtension(pi, { terminalId: "t2", herdr: fake.herdr, cacheDir });

    const first = await discover("startup");
    expect(readFileSync(first!.skillPaths![0], "utf8")).toContain("# hc v1");

    fake.skillText = "# hc v2";
    const second = await discover("reload");
    expect(second).toEqual(first);
    expect(readFileSync(second!.skillPaths![0], "utf8")).toContain("# hc v2");
  });

  it("returns undefined and writes nothing when hc --skill is unavailable", async () => {
    const cacheDir = tempDir();
    const { pi, discover } = fakePi();
    const fake = createFakeHerdr();
    fake.skillText = undefined;

    herdrExtension(pi, { terminalId: "t3", herdr: fake.herdr, cacheDir });

    expect(await discover("startup")).toBeUndefined();
    expect(existsSync(join(cacheDir, "hc", "SKILL.md"))).toBe(false);
  });

  it("preserves frontmatter if hc --skill already provides one with a description", () => {
    const withFm = "---\nname: hc\ndescription: Upstream hc skill\n---\n\n# hc manual";
    expect(formatHcSkill(withFm)).toBe(`${withFm}\n`);
  });
});
