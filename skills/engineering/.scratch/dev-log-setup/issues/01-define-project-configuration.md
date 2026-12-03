# Define project configuration and root safety

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Map: [Design dev-log setup and shared conventions](../map.md)

## Question

What is the smallest complete contract for the repo-local `dev-log.yaml`?

Decide the YAML keys and examples for the external, project-specific dev-log root and tags applied to every note. Define how paths resolve (including relative paths, home directories, and portability across machines), how setup establishes that the target is outside the repository, and what happens when the root is missing, inaccessible, or invalid. Decide tag syntax and normalization, including how common tags coexist with skill-owned tags.

State which persistent document categories this shared contract covers, including domain knowledge, rationale, research, specs, maps, and tickets, and distinguish them from disposable working files. Keep note-level metadata and workflow states for their own decisions. Do not introduce a global registry, loader, or extra configuration layer without an explicit trade-off.

The answer must include a minimal YAML example, validation/failure rules, and any portability limits. This is a design decision, not permission to write project configuration or implement setup.

## Comments

### Discussion history

The partial agreements below preserve the conversation's progression. The final resolution under `## Answer` supersedes statements that a decision or confirmation is still pending.

- Initial YAML has required `root` and `tags` fields. The root accepts an absolute path or `~/` path; expand the latter using the current user's home. No relative paths, environment-variable interpolation, per-machine override layer, or silent alternate location. The root is external and project-specific. Portability limits must be stated.
- Common tags augment, rather than replace, skill-owned tags. Exact tag rules and root validation/failure behavior remain open.
- The human accepted the artifact classification presented in conversation: durable glossary/domain knowledge, ADRs/rejected alternatives/rationale, cited research findings, architecture investigations/diagrams, maps, decision and implementation tickets, specs/plans, deferred work, review findings/disposition, bug investigations, meaningful validation summaries, and cited benchmark evidence belong in the dev-log. Handoff notes belong there while useful; their retention policy is not yet settled. Bases are dev-log assets; whether setup creates them is a later decision.
- Raw research excerpts, transcripts, agent checklists, full test logs, intermediate dumps, one-off helpers, and prototype source are temporary by default. Essential evidence referenced by a retained note may be retained with it. Reproducers may instead become maintained regression tests. Bug screenshots and sanitized API samples are retained when needed to understand a finding or ticket.
- Maintained product source, migrations, scripts, tests/fixtures/snapshots, user-facing documentation/runbooks, `AGENTS.md`, and `dev-log.yaml` stay in the repository. Build outputs/caches stay in their normal output locations. Secrets and unsanitized sensitive data do not belong in the dev-log; use appropriate restricted storage.
- Prototype findings must be preserved as documentation even when prototype source is not retained. Capture the question/scenario, observed behavior, useful examples or evidence, limitations, and conclusion so later development can refer to what was learned without relying on disposable source. Do not turn observations into unsupported guarantees or require retaining source by default.
- Temporary is a storage classification, not permission for automatic deletion. These are partial agreements, not a final ticket resolution.
- Root creation: if the root does not exist, setup shows the resolved path and asks before creating it. Other skills stop dev-log writes and direct the user to setup; they do not create an alternate location implicitly.
- Root boundary: resolve symlinks before checking. Reject the repository directory, descendants within it, and ancestors containing it, so neither redirected paths nor overly broad roots bring the repository into dev-log discovery. Invalid configuration or inaccessible storage blocks dev-log writes with a clear explanation and no repo-local fallback. Malformed YAML, missing required fields, a file instead of a root directory, or insufficient access must be reported before writing. A readable but read-only root may be read; a skill requiring persistence must report the failure rather than claim completion.
- `tags` is a required YAML list and may be empty (`tags: []`). Common tags are optional; skill-owned tags still apply.

### Final tag/schema agreements

- Store tag strings without a leading `#`. Preserve user casing and treat duplicate tags case-insensitively. Setup validates against Obsidian's documented format and presents corrections for confirmation instead of silently renaming invalid tags. Skills combine common and skill-owned tags without duplicates.
- Reject unknown or duplicate YAML keys, a blank/non-string `root`, and non-string tag entries. Only `root` and `tags` are supported, and both are required. No schema-version field or additional configuration layer is included initially.
- The complete contract is awaiting final human confirmation before resolution. This ticket does not decide note-level property schemas, tracker lifecycle tags, cleanup/retention schedules, Bases generation, or the later setup migration process.

### Tag documentation checked

Read the full official Obsidian Help source: [Tags](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Editing%20and%20formatting/Tags.md). It specifies YAML lists (examples omit `#`), slash-nested tags, letters/numbers/underscore/hyphen/slash and commonly accepted Unicode, at least one non-numerical character, no blank spaces, and case-insensitive tag identity. It also explicitly states that Bases `file.hasTag("a")` matches both `#a` and `#a/b`. This resolves the research subagent's snippet-truncation gaps. These are platform facts, not agreement on the configuration's tag policy. No in-app behavior has been tested.

## Answer

The human confirmed the complete contract after the live grilling exchange. This resolution is the implementation handoff for project configuration; it does not implement setup or configure a real vault.

### Minimal configuration

Repo-local `dev-log.yaml` has exactly two required fields:

```yaml
root: "~/Documents/My Vault/My Project"
tags:
  - "project/engineering-skills"
```

The example directory names are illustrative, not a required folder hierarchy. `tags: []` is valid. The later confirmed [frontmatter configuration extension](02-define-note-identity-and-links.md#configuration-extension-and-note-properties) adds an optional `frontmatter` mapping; its defaulting rules live in that ticket. Its supported value types and merge rules are resolved there. No separate vault path, project ID, schema version, global registry, environment-variable interpolation, runtime loader, or per-machine override layer is included initially.

### Root resolution and safety

- Accept an absolute filesystem path or a `~/` path expanded using the current user's home directory. Relative paths are invalid. The root is external and project-specific.
- Resolve symlinks before checking boundaries. Reject the repository itself, descendants within it, and ancestors containing it. A path that only appears external is not sufficient.
- When the root is missing, setup shows the resolved path and asks before creating it. Other skills stop dev-log writes and direct the user to setup rather than creating an implicit location.
- Malformed configuration, a file instead of a root directory, inaccessible storage, and insufficient permissions block writes with an actionable explanation. Validate before writing; never fall back to repo-local or alternate storage.
- A readable, read-only root may be read. A skill requiring persistence must report that it cannot save rather than claim completion.
- Portability is explicit: another machine must provide the configured location or have its configuration adjusted. `~/` is home-relative convenience, not a guarantee that the vault exists on another machine.

### Tags and schema validation

- Require a YAML mapping with required `root` and `tags`, plus the optional `frontmatter` extension linked above. Reject unknown or duplicate keys, missing required fields, a blank/non-string root, a non-list `tags` value, and non-string tag entries.
- Store tag strings without a leading `#`, preserving user casing. Follow Obsidian's documented format: alphabetic characters, numbers, underscore, hyphen, slash nesting, and commonly accepted Unicode; no blank spaces and at least one non-numerical character. Empty tag strings are invalid; an empty list is valid.
- Common tags augment skill-owned tags. Combine tags without case-insensitive duplicates; do not replace the skill's workflow tags.
- Setup validates tags and presents corrections for confirmation instead of silently renaming invalid tags. Consumers block writes on invalid configuration rather than inventing corrected values.

### Durable knowledge versus working material

| Destination | Included artifacts and limits |
| --- | --- |
| Dev-log | Glossary/domain notes, ADRs and rejected alternatives, rationale, cited research findings, architecture investigations and diagrams, maps, decision/implementation tickets, specs/plans, deferred work, review findings/disposition, bug investigations, meaningful validation summaries, and benchmark evidence supporting a decision. Handoff notes belong here while useful; retention schedules are not decided. Bases are dev-log assets; generation is a later decision. |
| Temporary working material | Raw transcripts, full test logs, copied research excerpts, agent checklists, intermediate dumps, one-off helpers, and prototype source by default. Retain essential evidence with the note that depends on it; screenshots and sanitized API samples qualify when needed to understand a finding or ticket. A reproducer may instead become a maintained repo regression test. |
| Repository | Maintained product source/scripts, migrations, tests/fixtures/snapshots, product documentation and operational runbooks, `AGENTS.md`, and `dev-log.yaml`. |
| Normal build/cache locations | Generated bundles, caches, and dependency folders; neither dev-log knowledge nor committed documentation by default. |
| Appropriate restricted storage | Secrets and unsanitized sensitive data. Do not copy them into the dev-log; reference access procedures without exposing credentials. |

Preserve conclusions, commitments, and evidence needed to understand or revisit them. Folder names do not determine whether an artifact is disposable: this effort's authoritative `.scratch/` tracker is a deliberate bootstrap exception, not scratch material to delete.

**Prototype findings must survive in document form even when prototype source does not.** Capture the question/scenario, observations, useful examples or evidence, limitations, and implications for development, so later work can use the findings without relying on disposable source. Do not overstate what the experiment established or require source retention by default.

“Temporary” is a storage classification, not permission for automatic deletion. This decision does not establish cleanup schedules.

### Boundaries and validation status

Note-level metadata, identity/linking, tracker lifecycle tags, Bases ownership, consumer adaptations, and setup rerun/migration behavior remain with the other map tickets. No new configuration fields or storage layers are required by this resolution.

Tag facts were checked against the [official Obsidian Help source](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Editing%20and%20formatting/Tags.md). No in-app tests, filesystem root-validation implementation, or vault writes were performed; those are not deliverables of this decision ticket.


### Clarification (2026-11-28): handoff notes are temporary

The user reclassified handoff notes as temporary working material, revising "handoff notes belong here while useful" above. The `handoff` skill keeps writing to the OS temporary directory and is unchanged. Durable findings from a session go to the dev-log through the skill that owns them (ADRs, research, prototype findings) before handing off.
