# Design dev-log setup and shared conventions

Labels: wayfinder:map

## Destination

An implementation-ready design for an adapted Matt Pocock setup skill and a shared external Obsidian dev-log contract, with the required downstream skill adaptations identified for handoff. Completion means no unresolved design decisions remain before implementation; this map does not implement the skills.

## Notes

- This effort deliberately uses Matt's existing local-Markdown tracker. Its conventions were in `docs/agents/issue-tracker.md`, removed once the map was complete. This bootstrap is not the future storage design.
- Future projects keep `AGENTS.md` and `dev-log.yaml` in the repository. The YAML names an external, project-specific dev-log root and tags applied to every note.
- Skills operate beneath that root and own their workflow tags and any layout. Tags and Obsidian wikilinks carry semantics instead of a mandatory folder hierarchy. Examples discussed, not yet a finalized lifecycle: `adr/accepted` and `wayfinder/grilling/open`.
- Markdown notes are authoritative. Obsidian Bases (a core plugin) may provide structured views, not separate state. Required third-party plugin integrations are not part of this design.
- The adapted setup targets only the external dev-log, not multiple tracker backends.
- Consult `grilling` and `domain-modeling` for decision sessions; `writing-for-agents` for proposed agent instructions. Use `research` through a subagent when external facts need verification.
- All initially charted tickets are HITL grilling decisions. Claim before work, resolve at most one non-research ticket per session, and refer to maps/tickets by linked title rather than bare number. Charting creates tickets without resolving them; later sessions work one decision at a time.
- Confirmed constraints above are the charting brief. Ticket resolutions are indexed below, with authoritative detail in their tickets.

## Decisions so far

- [Define project configuration and root safety](issues/01-define-project-configuration.md): Root/tag configuration (with a linked later frontmatter extension), external-root safety and failure rules, and the durable-knowledge versus temporary-material boundary.
- [Define note identity, properties, and Obsidian links](issues/02-define-note-identity-and-links.md): Path identity, frontmatter defaults, scoped discovery and vault-qualified links, plus reference-freshness checks and review metadata; later clarified to allow `{{date}}`/`{{time}}` placeholders in defaults.
- [Define dev-log tracker states and relationships](issues/03-define-dev-log-tracker.md): Tag-authoritative lifecycles, linked dependencies and ordered decisions, no claims or mandatory triage, and resolution/history repair rules.
- [Define skill discovery and the compatibility handoff](issues/04-define-consumer-handoff.md): Bundled contract discovery, fail-safe consumer boundaries, staged adaptations and acceptance checks, with human-approved implementation orchestration; later moved the discovery block to a gitignored, setup-owned `DEV-LOG.md`.
- [Choose Bases views and their ownership](issues/06-choose-bases-views.md): Optional project-named, user-owned dashboard with four root-scoped views; generation support requires validation and never implies a frontier or code freshness.
- [Define setup workflow, reruns, and acceptance checks](issues/05-define-setup-workflow.md): Preview/approval and minimal writes, canonical AGENTS discovery, non-destructive reruns/recovery, and separate configuration/dashboard/compatibility outcomes.

## Not yet specified

None. All charted decisions are resolved; the route is clear for implementation handoff. Implementation, migrations, and validation execution are not deliverables of this map.

## Out of scope

- Copying, renaming, installing, or modifying the skill collection; this effort hands implementation off.
- Migrating existing project notes or this effort's bootstrap documents into a vault.
- GitHub/GitLab backends, synchronization with hosted trackers, and a global project registry.
- A custom Obsidian plugin, runtime configuration service, or independent task database.
- Imposing a vault-wide folder hierarchy or reorganizing unrelated personal notes.
