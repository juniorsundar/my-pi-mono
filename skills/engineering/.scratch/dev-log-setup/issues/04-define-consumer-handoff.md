# Define skill discovery and the compatibility handoff

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Blocked by: 01, 02, 03
Map: [Design dev-log setup and shared conventions](../map.md)

Prerequisites:

- [Define project configuration and root safety](01-define-project-configuration.md)
- [Define note identity, properties, and Obsidian links](02-define-note-identity-and-links.md)
- [Define dev-log tracker states and relationships](03-define-dev-log-tracker.md)

## Question

How do adapted skills discover and obey the dev-log contract, and what changes must be handed off for the existing skill collection?

Own the canonical `AGENTS.md` pointer wording and the rule for reading repo-local `dev-log.yaml` before accessing persistent documents. Decide consumer behavior when configuration is absent or invalid and when an unadapted skill instructs an agent to write to a repo-local path. Establish the boundary between the shared contract and each skill's own conventions; do not assume an AGENTS pointer automatically fixes hardcoded paths.

Use the installed Matt skills as read-only source material to inventory affected consumers: setup reference docs, domain modeling and ADR formats, research, Wayfinder, specs/tickets, triage and out-of-scope notes, review, and other glossary/ADR readers. Decide what constitutes compatible support and the minimum ordered adaptation handoff, without editing those skills.

Carry forward the resolved [note identity and reference-freshness contract](02-define-note-identity-and-links.md#code-references-and-freshness): code-changing skills check affected current references before completion, distinguish historical evidence, and flag unresolved guidance; an on-demand review reconciles outside changes. Decide the concrete consumer changes, review entry point, coverage limits, and acceptance cases (including moves, symbol changes with stable paths, mixed historical/current notes, and unresolved concerns). Use the agreed metadata rather than inventing a competing review state.

Carry forward the resolved [personal dev-log tracker contract](03-define-dev-log-tracker.md#answer), including the deliberate departure from Matt’s defaults: no claims or ownership fields, one active session per map, no mandatory implementation triage, authoritative composite workflow tags, linked dependencies, ordered decisions, and `## Resolution` outcomes. Identify consumer instructions that must change; do not migrate this effort’s bootstrap tracker or assume the installed skills already comply.

The answer must include the pointer text, consumer failure/conflict rules, and a path-specific change list with acceptance criteria. Copying, renaming, installing, or migrating the skill collection and moving this effort's bootstrap tracker are outside this ticket.

## Comments

The discussion below preserves incremental agreements. The final human-confirmed contract under `## Answer` supersedes earlier statements that a subsequently settled decision remains open.

### Confirmed discovery and compatibility boundary

- The human agreed the common dev-log contract lives in one reference document bundled with the adapted setup skill. Consuming skills point to that document. Repo `AGENTS.md` points agents to repo-local `dev-log.yaml` and the shared reference before persistent-development-knowledge operations. YAML holds project-specific values; the reference owns validation, metadata/linking, tracker, and reference-maintenance rules. Do not duplicate the contract into each skill, add extra repo documentation, or implement a runtime loader.
- The human agreed missing/invalid configuration or an unadapted skill's legacy durable-write instructions stop the persistence step with an explanation, rather than improvise a destination. Safe read-only exploration may continue, but do not claim completion when required findings/resolutions were not saved. An AGENTS pointer alone does not establish compatibility of installed skills.
- The read-only [installed skill consumer inventory](../consumer-inventory.md) identifies concrete producer/consumer paths, legacy assumptions, and acceptance probes. Its suggestion of another generated repo reference was rejected in favor of the human-confirmed bundled shared reference; it is evidence, not adopted policy.
- The human accepted this pointer form (setup substitutes the actual installed reference path):

  ```markdown
  ## Dev-log

  Before reading or writing persistent development knowledge, read
  `dev-log.yaml` and `<installed setup skill>/dev-log-contract.md`.
  Before completing code changes, follow that contract’s reference-maintenance procedure.
  ```

- Missing/unavailable shared reference is broken setup: report it rather than search unrelated locations or copy the contract into the repo.
- The human accepted “review dev-log references” as the on-demand entry point to the shared reference-maintenance procedure, without a new skill, service, or extra code-review axis initially. Review root-scoped notes against current code, distinguish historical evidence, repair clear paths, assess meaning, record unresolved concerns with agreed metadata, and report coverage/limits rather than certify global freshness.
- The human agreed to omit the separate `triage` skill from the minimum adapted set. Do not advertise the installed original as dev-log-compatible or impose its five-role/hosted-issue workflow. Preserve durable rejected/deferred rationale through the dev-log history contract rather than introducing a separate triage system.
- The human rejected blanket sequential implementation and confirmed an `## Orchestration` section in the implementation plan, not project YAML. The lead proposes independent parallel work with reasons, sequential dependencies/shared-file risks, worker scopes, and integration/validation steps; the human may suggest changes.
- The human approves the orchestration plan before parallel implementation workers launch. Material changes caused by conflicts require renewed approval. Workers do not independently broaden assignments.
- One lead coordinates ticket advancement, integration, reference maintenance, and final validation. Workers report results rather than independently close tickets or update shared tracker notes. Parallel work uses explicitly separated scopes or isolated workspaces; overlapping changes are serialized or integrated by the lead. No claims or scheduling system is added. The single active session per Wayfinder decision map remains unchanged.
- The human confirmed a three-stage adaptation handoff: (1) shared contract and adapted setup, (2) knowledge/tracking producers including domain modeling, research/prototypes, Wayfinder/specs/tickets, (3) execution and readers including implementation, debugging, TDD, guide, review and remaining glossary/ADR consumers. These are dependency stages, not a prohibition on approved parallel adaptations. A dependent workflow is not advertised as supported until the consumers it relies on are compatible.
- The human confirmed compatibility checks must cover descriptions, main instructions, referenced templates and delegated-agent prompts, plus observed representative agent scenarios. Cover valid and malformed/unavailable configuration, no silent legacy writes, note/tracker metadata and transitions, durable findings independent of disposable sources, reference moves and stable-path symbol changes, mixed historical/current notes, unresolved flags, and approved orchestration with lead-only tracker advancement. A text search or pointer/path replacement alone is not sufficient.
- The human confirmed individual skills own their non-tracker tags and discovery rules and must specify them before being declared compatible. Follow the shared contract; do not add a central YAML tag catalogue, duplicate ADR state in tags/properties, or rely on folder placement alone.
- All proposed branches are agreed. Await final confirmation of the complete handoff before resolving; no installed skills have been adapted or tested for compatibility.

## Answer

The human confirmed the complete handoff after the live grilling exchange. This resolution specifies discovery, compatibility boundaries, adaptation order, and acceptance requirements; it does not adapt/install skills or migrate this effort's bootstrap tracker.

### Shared contract and canonical discovery pointer

One plain `dev-log-contract.md`, bundled beside the adapted setup skill, owns common configuration validation, storage boundaries, note metadata/linking, tracker rules, and reference maintenance. YAML holds project-specific values. Consumers point to the shared document rather than duplicate it. No generated repo-local contract copy, runtime loader, or central YAML tag catalogue is added.

Setup substitutes the actual installed reference path in this `AGENTS.md` section:

```markdown
## Dev-log

Before reading or writing persistent development knowledge, read
`dev-log.yaml` and `<installed setup skill>/dev-log-contract.md`.
Before completing code changes, follow that contract’s reference-maintenance procedure.
```

The placeholder is illustrative, not text to leave in a configured project. If the reference is unavailable, report broken setup rather than searching unrelated locations or copying the contract into the repo. Setup/rerun handling of pre-existing AGENTS/CLAUDE instructions is owned by the setup-workflow decision.

### Failure and compatibility boundaries

- Missing/invalid configuration or unavailable shared reference produces an actionable explanation; do not invent a fallback destination.
- An unadapted skill's instructions to persist durable knowledge in legacy repo-local locations stop that persistence step. Do not silently relocate or reinterpret the workflow.
- Safe read-only exploration may continue. Required persistence failures prevent a completion claim.
- Installed does not mean compatible. A dependent workflow is supported only when the consumers and references it relies on are compatible.
- The separate Matt `triage` skill is outside the minimum adapted set. Do not advertise the original as dev-log-compatible or impose its hosted-issue/five-role workflow. Preserve durable rejected/deferred rationale under the agreed history contract without introducing a separate triage system.
- No migration of this effort's `.scratch/`, root glossary, or existing `docs/agents/` is authorized by this decision.

### Ordered path-specific adaptation handoff

The read-only [installed skill consumer inventory](../consumer-inventory.md) records inspected file paths, line references, conflicting assumptions, and evidence. It is not a compatibility manifest. Use these dependency stages:

| Stage | Principal paths, relative to the skills installation | Required adaptation |
| --- | --- | --- |
| Foundation | `setup-matt-pocock-skills/SKILL.md`, its legacy seed references, new `setup-matt-pocock-skills/dev-log-contract.md` | Dev-log-only setup, YAML/shared-reference discovery, accurate support reporting; replace or retire conflicting seed assumptions rather than duplicate the common contract. |
| Knowledge and tracking | `domain-modeling/{SKILL.md,GLOSSARY-FORMAT.md,ADR-FORMAT.md}`; `research/SKILL.md`; `prototype/{SKILL.md,LOGIC.md,UI.md}`; `improve-codebase-architecture/SKILL.md`; `handoff/SKILL.md`; `wayfinder/SKILL.md`; `to-spec/SKILL.md`; `to-tickets/SKILL.md` | External durable notes; explicit skill-owned tags/discovery; retained findings independent of disposable source; path identity, dependencies/order, no claims or mandatory triage, tag-authoritative lifecycles, `## Resolution`, and history/partial-update repair. |
| Execution and readers | `implement/SKILL.md`; `implement-spec/SKILL.md`; `tdd/SKILL.md`; `diagnosing-bugs/SKILL.md`; `guide/SKILL.md`; `code-review/SKILL.md`; `pr/SKILL.md`; `codebase-design/DESIGN-IT-TWICE.md` | Compatible knowledge/spec/ticket discovery, reference-maintenance completion checks, and approved orchestration rather than implicit maximum concurrency. Preserve existing review axes rather than introduce another by assumption. |

Stages express dependencies, not a prohibition on approved parallel adaptations within them. Each skill must define its own non-tracker tags and discovery conventions before it is marked compatible. Follow shared metadata/linking and authoritative-tag rules: do not duplicate ADR state in properties and tags or make folder placement the sole discovery mechanism. Detailed skill-owned conventions belong to those adaptations, not additional project YAML fields.

### Reference maintenance and on-demand entry point

Asking **“review dev-log references”** reaches a procedure in the shared contract. No new skill, checker service, or additional code-review axis is required initially. Reuse the same maintenance rules for code-changing workflows and explicit reconciliation:

- Check notes within the configured root against the current repository, respecting scoped discovery and access boundaries.
- Distinguish historical revision-pinned evidence from current guidance, including notes containing both.
- Repair clear path changes, assess affected explanations/symbol references, and record unresolved concerns using the already-agreed `code-paths` and `code-review-needed` conventions. A path that exists is not evidence its description remains correct.
- Reconcile changes made outside the adapted workflows on demand. Report what was checked and what could not be established rather than certify global freshness.
- Bases may surface the recorded review queue; they are not an external code validator. Absent/false flags are not guarantees of currentness.

### Human-approved implementation orchestration

Implementation plans contain `## Orchestration`, not an extra YAML configuration section or scheduling system. The lead proposes:

- Independent parallel work and why it is independent.
- Sequential dependencies and shared-file risks.
- Worker scopes, integration, and validation steps.

The human may suggest changes and approves the plan before parallel implementation workers launch. Material changes caused by conflicts require renewed approval; workers do not independently broaden assignments.

One lead owns ticket advancement, integration, reference maintenance, and final validation. Workers report results rather than independently closing tickets or updating shared tracker notes. Use explicitly separated scopes or isolated workspaces; serialize overlapping changes or integrate them through the lead. No claims are introduced. The single-active-session convention for Wayfinder decision maps remains unchanged.

### Compatibility acceptance requirements

Inspect each skill's description, main instructions, referenced templates, and delegated-agent prompts, then exercise representative scenarios and observe agent behavior. A pointer addition, path replacement, or text search alone is insufficient.

Required acceptance coverage:

- Valid configuration; missing/malformed configuration; inaccessible/read-only storage; symlink/root boundary violations; unavailable shared reference. Apply the resolved read-versus-write rules, actionable failures, and no-fallback behavior without false completion claims.
- Legacy durable-write instructions fail safely rather than silently writing to `.scratch/`, repo-root glossary/ADRs, or `.out-of-scope/`.
- Notes and tickets use the resolved metadata, tag authority, vault-qualified links, dependencies/order, lifecycle transitions, no-claim policy, and interrupted-update repair.
- Durable research, prototype, architecture, and useful handoff findings survive independently of disposable source, branch, raw log, or HTML report.
- Reference review covers file moves, symbol changes with stable file paths, mixed historical/current notes, outside-workflow changes, and unresolved concerns. Clear review flags only after all recorded concerns are addressed; report coverage limits.
- Parallel implementation follows approved worker scopes and lead-owned tracker advancement/integration/validation. Material changes require renewed approval.

These are implementation acceptance requirements, not tests performed in this planning session. No installed skill has been adapted or compatibility-tested here. Exact setup write/rerun behavior and Bases view generation/ownership remain with their existing decision tickets.


### Clarification (2026-11-27): local discovery file

The committed `## Dev-log` block exposed machine-specific paths to collaborators. The user chose to move it: setup writes the block to `AGENTS.local.md`, appends `If `AGENTS.local.md` exists, read it.` as the last line of the project instruction file (`AGENTS.md`, else `CLAUDE.md`, else a new `AGENTS.md`), and in Git projects adds `dev-log.yaml` and `AGENTS.local.md` to `.gitignore`. An existing `## Dev-log` section in `AGENTS.md`/`CLAUDE.md` moves to `AGENTS.local.md`. Pi does not auto-load `AGENTS.local.md`; the read line is the only hop. A personal `~/.pi/agent/AGENTS.md` pointer was considered and declined. The file was later renamed `DEV-LOG.md`, wholly owned by setup, because `AGENTS.local.md` is a user convention in other projects; the read line became `If `DEV-LOG.md` exists, read it.`

### Clarification (2026-11-28): domain-modeling adapted

`skills/domain-modeling/` replaces the installed skill under the same name. Decisions with the user: no repo fallback (without `dev-log.yaml` the skill saves nothing and points to `/setup-dev-log`); one glossary note per context tagged `glossary`, terms as headings, context map tagged `glossary/map`; ADR state in exactly one of `adr/proposed|accepted|deprecated|superseded` with `supersedes`/`superseded-by` links; `ADR-NNNN Title.md` numbering found by scanning ADR-tagged notes. This settles the convention the accepted-ADR dashboard view was waiting on.

### Clarification (2026-11-28): research adapted

`skills/research/` replaces the installed skill under the same name. Decisions with the user: one note per research question beneath the dev-log root, tagged `research`, every claim cited; a `for:` link to the ticket or decision it serves, with a link back from that note; short quotes only where exact wording matters; without `dev-log.yaml`, findings are returned in the reply, unsaved, with a pointer to `/setup-dev-log`.

### Clarification (2026-11-28): grill-with-docs and prototype

`grill-with-docs` needed no change: it calls `grilling` and `domain-modeling`, and a test wrote glossary terms and ADRs to the dev-log. `skills/prototype/` replaces the installed skill under the same name. Decisions with the user: a findings note tagged `prototype` (question, tried, observed, verdict and limits) with a `for:` link to the ticket or decision and a link back; prototype source stays where it was built, and goes to a throwaway branch only when the user asks, linked from the note; prototypes keep living next to the code they serve while in use.

### Clarification (2026-11-28): handoff unchanged, improve-codebase-architecture excluded

`handoff` stays as installed: handoff notes are temporary (see the configuration decision's clarification), and it already writes to the OS temp directory and references other artifacts instead of duplicating them. `improve-codebase-architecture` is excluded from this effort at the user's request, because it encodes another person's architecture practices. It stays installed but is not adapted to the dev-log; it still reads repo-root `GLOSSARY.md`/ADRs and writes its report to temp.

### Clarification (2026-11-28): wayfinder adapted

`skills/wayfinder/` replaces the installed skill under the same name, applying the tracker decision: maps and tickets are dev-log notes with `wayfinder/...` tags, `map`/`order`/`blocked-by` links, no claims, one session per map, `## Resolution` and map indexing as the contract describes. Research and prototype tickets resolve through the adapted skills with `for:` links instead of throwaway branches. This repo's `.scratch/dev-log-setup/` map stays as a historical record in the old format.


### Clarification (2026-11-28): to-spec and to-tickets adapted

`skills/to-spec/` and `skills/to-tickets/` replace the installed skills under the same names. Decisions with the user: a spec is one note tagged `spec`, using the existing template, with `for:` to its map or decision and a link back; `ready-for-agent` is dropped. Implementation tickets are notes tagged `ticket/open` with a `spec:` link and `blocked-by` links, no `order`, created first and linked in a second pass. `to-spec` keeps confirming only the testing seams; `to-tickets` keeps its breakdown review.

### Clarification (2026-11-28): implementation skills adapted

`skills/implement/`, `implement-spec/`, `tdd/`, `diagnosing-bugs/` and `code-review/` replace the installed skills under the same names. Decisions with the user: finished tickets get `## Resolution` with the commit and switch to `ticket/closed`; `implement-spec` writes `## Orchestration` into the spec and waits for the user's approval before any implementation, with only the lead updating dev-log notes; exploration notes stay in the OS temp directory; `diagnosing-bugs` always writes a `bug` note (with `issue:` to the external tracker) for tracked bugs and for non-obvious ones, and updates the external tracker or PR as well; `code-review` finds specs through the dev-log and saves a review only when asked. Glossary and ADRs are read by tag. `guide` is deferred to last.

### Clarification (2026-11-28): guide adapted

`guide` was the user's own skill, not from the upstream collection. It moved to `skills/guide/`; the original folder is kept at `~/.pi/agent/guide-skill-original-backup`. Decisions with the user: load a dev-log ticket, a spec (its next ticket by the contract's choosing rule) or a freeform goal; tickets stay unchanged until wrap-up, when the user is asked whether to close; the agent runs reference maintenance at wrap-up and asks before rewriting what a note says; the user commits, with a suggested message; glossary and ADRs are read by tag.
