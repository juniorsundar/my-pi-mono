# Define setup workflow, reruns, and acceptance checks

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Blocked by: 01, 02, 03, 04, 06
Map: [Design dev-log setup and shared conventions](../map.md)

Prerequisites:

- [Define project configuration and root safety](01-define-project-configuration.md)
- [Define note identity, properties, and Obsidian links](02-define-note-identity-and-links.md)
- [Define dev-log tracker states and relationships](03-define-dev-log-tracker.md)
- [Define skill discovery and the compatibility handoff](04-define-consumer-handoff.md)
- [Choose Bases views and their ownership](06-choose-bases-views.md)

## Question

What exactly should the adapted prompt-driven setup skill do, ask, preview, write, and report?

Using the resolved shared contract, define exploration of an existing project, collection of the dev-log root/common tags, confirmation before writing, the supported write set, and the completion criteria. The target workflow is dev-log-only, not a selector for GitHub/GitLab/repo-local trackers. Specify how to update `AGENTS.md` without duplicating blocks or overwriting unrelated instructions, including projects that already have `CLAUDE.md`.

Decide rerun behavior for existing YAML, notes, Bases, and legacy `docs/agents/*.md` configuration; distinguish offered migrations from automatic actions. Define non-destructive behavior on invalid inputs, conflicts, inaccessible vaults, and partial writes. State how setup reports unsupported consumers rather than promising compatibility it has not established.

Apply the resolved [shared contract discovery and compatibility handoff](04-define-consumer-handoff.md#answer): use the actual installed bundled-reference path in the canonical AGENTS pointer, generate no repo-local contract copy, and do not advertise compatibility merely from skill installation. Respect its staged support boundary and triage exclusion. This ticket owns the exact setup preview/write/rerun behavior, not a redesign of those decisions.

Apply the resolved [Bases generation and ownership policy](06-choose-bases-views.md#answer): offer one optional project-named dashboard under the root with the four agreed views; preserve user-owned dashboards unless an update/replacement is approved; and report Base generation separately from Markdown setup. Describe the preview, supported-template validation evidence, existing-file handling, and inability-to-generate behavior without changing that policy or pretending the template has already been tested.

The answer must contain an implementation-ready process, examples of the proposed output, an explicit write/preservation policy, and human-checkable acceptance cases covering fresh setup, rerun, legacy setup, invalid configuration, and interrupted setup. It must not implement the skill or migrate this project.

## Comments

The discussion preserves incremental agreements. The final human-confirmed contract under `## Answer` supersedes statements that confirmation remains pending.

### Confirmed exploration, preview, and write boundary

- The human agreed setup inspects existing configuration/instructions, collects only missing choices, then presents one complete write preview for approval. Include resolved root/vault paths, proposed YAML, instruction changes, optional dashboard name, conflicts and unsupported consumers. Missing-root creation must be explicitly previewed; exploration makes no filesystem changes.
- The human agreed `AGENTS.md` is the canonical entry point even if `CLAUDE.md` exists, deliberately replacing Matt's existing-CLAUDE preference. Preserve unrelated instructions. Show conflicting legacy rules in CLAUDE and propose targeted repairs for approval; do not silently leave competing configurations or overwrite the file. Do not create CLAUDE unnecessarily; edit an existing one only for approved instruction-conflict repair.
- The human agreed the supported write set is repo-local `dev-log.yaml`, the AGENTS discovery section, missing external root if approved, optional project-named Base if requested/supported, and explicitly approved instruction-conflict repairs. No empty glossary/ADR/map/ticket scaffolds, folder hierarchy, or repo-local reference copies.
- The human agreed reruns reuse valid values and ask only about requested changes or unresolved problems. If everything matches, perform no writes. Invalid YAML produces explained errors and a previewed correction, not a reset to defaults. Preserve comments/formatting where practical.
- The human agreed legacy notes and `docs/agents/*.md` remain in place. Propose removal/replacement of conflicting active instruction pointers for approval; report that historical material is not migrated. Moving/deleting it is a separate explicitly requested task.
- The human agreed a root change is configuration repointing, not content migration. Preview old → new paths, warn notes/dashboards remain at the old root, inspect the new root for conflicts, and require explicit approval. Changed frontmatter defaults do not bulk-rewrite existing notes.
- The human agreed to validate first, create an approved missing root, write configuration, then update instruction pointers, and handle the optional Base separately afterward. If any core step fails, stop and report exactly what changed and what remains unfinished. A rerun inspects partial state and previews repairs rather than automatically deleting created files or rolling back over possible user edits. File edits are not a transaction.
- The human agreed approved writes must check that affected files still match the inspected preview state. If they changed meanwhile, refresh the preview and obtain approval again instead of overwriting. Approval applies only to the shown changes.
- The human agreed completion reports separate Markdown configuration (YAML, root/vault validation, shared reference, active instruction consistency), dashboard (created/preserved/declined/unavailable with validation limits), and skill compatibility (established support versus unsupported/unverified). Optional dashboard failure does not invalidate a successful core setup; configuration alone does not establish all installed skill compatibility.
- Acceptance cases and complete process await final review and confirmation. This is a discussion record, not a resolution.

## Answer

The human confirmed the complete setup workflow after the live grilling exchange. This is an implementation-ready design and acceptance handoff, not a setup implementation or permission to migrate this project's bootstrap documents.

### 1. Explore without writing

Inspect existing repo-local configuration, `AGENTS.md`, any `CLAUDE.md`, legacy setup pointers, the bundled contract, and relevant root/dashboard locations. Respect the previously resolved scoped-discovery boundaries; do not inspect unrelated vault notes.

Reuse valid existing choices. Collect only missing values or explicitly requested changes: the external dev-log root, common tags, optional frontmatter defaults, and whether to create the optional dashboard with its proposed project-specific filename.

Apply the resolved schema, path, symlink, permission, and unique vault-boundary checks. Do not guess an ambiguous vault or silently correct invalid YAML. Missing-root creation is previewed, not performed during exploration. An unavailable shared reference is broken setup, not permission to generate a repo-local copy.

### 2. Preview the complete write set and obtain approval

Show:

- Resolved root and vault paths, including old → new paths for root changes.
- Proposed `dev-log.yaml` and exact instruction changes.
- Missing-root creation, if necessary.
- Optional Base path and supported-template validation/generation status.
- Conflicts, preserved legacy material, and unsupported/unverified consumers.

Example configuration:

```yaml
root: "~/Documents/My Vault/My Project"
tags:
  - "project/my-project"
frontmatter:
  project: "my-project"
```

The folder names and project label are illustrative. The schema and defaults follow the earlier configuration/note decisions; no new fields are introduced here.

Example AGENTS output, with the placeholder replaced by the actual installed path during setup:

```markdown
## Dev-log

Before reading or writing persistent development knowledge, read
`dev-log.yaml` and `<installed setup skill>/dev-log-contract.md`.
Before completing code changes, follow that contract’s reference-maintenance procedure.
```

No writes before approval. Immediately before applying approved edits, check that affected files still match the inspected preview state. If they changed, present a refreshed preview and obtain approval again. Approval applies only to the changes shown, not whatever content is present later.

### 3. Apply the minimal approved writes

After validation and approval, apply in order:

1. Create the approved missing external root, if needed.
2. Write/update repo-local `dev-log.yaml`.
3. Update the canonical AGENTS discovery section and explicitly approved instruction-conflict repairs.
4. Handle the optional project-named Base separately under the resolved Bases generation/ownership policy.

`AGENTS.md` is canonical even if `CLAUDE.md` exists. Preserve unrelated instructions; update an existing section without duplication. Do not create CLAUDE unnecessarily. If an existing CLAUDE contains conflicting legacy storage rules, show the conflict and apply only approved targeted repairs rather than silently leaving competing active instructions or overwriting the file.

The supported write set is limited to those files, the approved root, the optional Base, and explicitly approved instruction-conflict repairs. Do not scaffold empty glossaries, ADRs, maps, tickets, folder hierarchies, or repo-local shared-reference documents. Skills create knowledge notes when there is actual knowledge to record.

### 4. Reruns, legacy preservation, and root changes

- Reuse valid values and ask only about requested changes or unresolved problems. An already matching setup is a no-op with no writes.
- Explain invalid YAML and preview corrections rather than replace it with defaults. Preserve user comments/formatting where practical.
- Leave old notes and legacy `docs/agents/*.md` files in place. Propose removal/replacement of conflicting active pointers for approval; report that historical material was not migrated.
- Moving/deleting legacy knowledge is a separate explicitly requested task, not implicit setup cleanup.
- Changing the root repoints configuration; it does not migrate notes or dashboards. Preview old → new locations, warn that old content stays behind, inspect the new root for conflicts, and obtain explicit approval.
- Changing frontmatter defaults does not rewrite existing notes.
- Inspect existing dashboards before proposing another. Preserve user-owned Bases unless an update/replacement is explicitly approved; repo renames do not automatically rename the dashboard.

### 5. Failures and non-destructive recovery

Validate before writing. If a core step fails, stop and report exactly what changed, what was preserved, and what remains unfinished. Do not claim full success or silently use a fallback root.

A rerun inspects partial state and previews repairs. Do not automatically delete newly created files or roll back over possible user edits. Root creation, configuration, instruction updates, and dashboard writes are not one atomic transaction.

Handle dashboard failure separately after the core setup. Markdown configuration can succeed without a Base; inability to generate safely must be explicit rather than silently weakening isolation or filter semantics. Follow the resolved requirement for in-app template validation before advertising dashboard support, plus project-specific path/YAML validation during setup.

### 6. Verify and report distinct outcomes

| Outcome | Completion criterion and reporting |
| --- | --- |
| Markdown configuration | YAML, root/vault validation, available shared reference, and active instruction pointers are consistent. Identify incomplete core steps instead of reporting success. |
| Dashboard | Report created, preserved, declined, or unavailable, with validation evidence/limits. Optional dashboard failure does not negate successful Markdown configuration. |
| Skill compatibility | Distinguish established support from unsupported/unverified workflows using the resolved compatibility handoff, never infer support from installation alone. Triage remains outside the minimum adapted set. |

Configuration success is not proof that every installed consumer is adapted. The workflow remains prompt-driven; no runtime loader, compatibility service, or new configuration layer is introduced.

### Acceptance cases for implementation

| Case | Required observed result |
| --- | --- |
| Fresh setup | Read-only exploration; complete preview/consent; valid YAML and actual installed-reference pointer; only approved minimal writes; no empty knowledge scaffolds. |
| Matching rerun | Reuse values, do not duplicate sections, and perform no writes. |
| Requested changes | Show targeted edits and preserve unrelated content/comments where practical. Existing notes do not receive new defaults retroactively. |
| Existing CLAUDE/legacy setup | AGENTS remains canonical; conflicting active pointers are repaired only with approval. Historical documents stay in place; no implicit migration/deletion. |
| Root repointing | Preview old/new paths and retained old content; validate new target/conflicts; obtain approval without moving notes or dashboards. |
| Invalid/unavailable input | Apply prior schema/path/access/vault-boundary rules; actionable failure, no fallback or false completion. Invalid YAML is not reset silently. |
| Preview state changed | Detect intervening file edits; refresh the preview and seek approval rather than overwrite. |
| Interrupted setup | Report exact partial state; rerun inspects and previews non-destructive repairs without automatic rollback/deletion. |
| Optional dashboard | Respect project naming, user ownership, template/project-specific validation, and separate unavailable/failure reporting. |
| Compatibility | Report evidence-based support and unsupported/unverified consumers; do not equate valid configuration or installed skills with verified compatibility. |

These are requirements for implementation and observed scenario testing, not tests performed during this decision session. The authoritative details of common schema/root safety, notes, tracker, consumer handoff, and Bases remain in their respective resolved tickets rather than being redefined here.


### Clarification (2026-11-27): write set

The write set now targets `DEV-LOG.md` (wholly owned by setup; originally `AGENTS.local.md`) for the Dev-log section, appends one read line to the project instruction file, and adds `.gitignore` entries in Git projects. See the clarification on the consumer-handoff decision.
