# Installed skill consumer inventory

Read-only reconnaissance for [Define skill discovery and the compatibility handoff](issues/04-define-consumer-handoff.md). Paths below are relative to `/home/juniorsundar/.pi/agent/skills/`, whose installed folders may be symlinks. Line references describe the inspected versions, not a permanent compatibility manifest. No installed skills were edited.

## Confirmed architecture boundary

The existing setup is prompt-driven, not a script or runtime configuration loader (`setup-matt-pocock-skills/SKILL.md:15`). Existing consumers read prose pointers and frequently hardcode paths themselves. The human chose one plain reference document bundled with the adapted setup skill, not another generated repo-local `docs/agents/` document. A user-invoked skill need not be invoked to read a linked plain reference file beside it. The scout's recommendation to generate `docs/agents/dev-log.md` is not adopted.

## Path-specific adaptation surface

| Files | Inspected locations | Change needed for compatibility |
| --- | --- | --- |
| `setup-matt-pocock-skills/SKILL.md` | 3, 9–15, 25–30, 38–63, 69–116 | Replace backend selection and repo scaffolds with dev-log configuration and shared-reference discovery; show actual consumer support rather than infer it from installation. Detailed setup behavior belongs to its open decision ticket. |
| `setup-matt-pocock-skills/{issue-tracker-local,issue-tracker-github,issue-tracker-gitlab,domain,triage-labels}.md` | Local 3, 25–30; GitHub 43–50; GitLab 39–46; domain 7–38; triage 3–15 | Legacy seed assumptions conflict with the target. Decide retirement/replacement during implementation; do not duplicate the common contract into generated repo docs. |
| `domain-modeling/SKILL.md`, `GLOSSARY-FORMAT.md`, `ADR-FORMAT.md` | Skill 10–40, 60–74; glossary 33–59; ADR 3–5, 21, 27 | Replace root glossary/ADR and context-folder assumptions with dev-log discovery. ADR Status property conflicts with tag authority; finalize skill-owned conventions before claiming support. |
| `research/SKILL.md` | 3, 10–12 | Description promises findings in repo; body repeats it. Store durable cited findings in dev-log. |
| `prototype/SKILL.md`, `LOGIC.md`, `UI.md` | Skill 8, 21–26; logic 58; UI 100–105 | Persist prototype findings independently of disposable source/throwaway branches. |
| `improve-codebase-architecture/SKILL.md` | 14, 25, 39, 54–70 | Replace glossary/ADR reads; preserve durable architecture findings even if HTML is temporary. |
| `handoff/SKILL.md` | 8, 12 | Existing OS-temp handoff behavior needs an explicit durable-versus-temporary rule consistent with the document-scope resolution. |
| `wayfinder/SKILL.md` | 21–25, 57, 65–71, 113–128 | Replace issue-ID identity, native blocking, claims, branch-only research persistence and parallel-session expectations with resolved note/tracker contracts. |
| `to-spec/SKILL.md` | 3, 9, 19 | Replace issue publishing/ready-for-agent labeling with dev-log spec discovery and skill-owned conventions. |
| `to-tickets/SKILL.md` | 3, 11, 58–82, 105 | Replace backend/local-path split and readiness state with implementation lifecycle tags and dependency links. |
| `triage/SKILL.md`, `OUT-OF-SCOPE.md`, `AGENT-BRIEF.md` | Skill 19–45, 58–85; scope 3–17, 70–105; brief 9–17, 113–145 | Five-role/hosted-tracker workflow is not mandatory in target. Scope KB deletion on reconsideration conflicts with retained rationale. Decide optional adaptation versus unsupported/omitted status. |
| `implement/SKILL.md` | 9–17 | Read dev-log tickets/specs; run reference-maintenance completion procedure. |
| `implement-spec/SKILL.md` | 9–40 | Replace claim/frontier/closure instructions, preserve durable findings, and add reference-maintenance completion gate. Clarify implementation parallelism rather than extend map-session rules silently. |
| `tdd/SKILL.md` | 10, 34–38 | Replace glossary/ADR discovery and include reference maintenance when completing code changes. |
| `diagnosing-bugs/SKILL.md` | 10, 114–138 | Preserve sanitized durable investigation findings and update glossary/ADR discovery; reference maintenance after fixes. |
| `guide/SKILL.md` | 28, 73–79 | Replace stale `.scratch/.../tickets/` and legacy `CONTEXT.md` assumptions; guide reference maintenance at wrap-up. |
| `code-review/SKILL.md` | 13, 25–32, 58–80 | Replace repo-local spec search. Existing review is diff-based Standards/Spec only; no reference checker. Do not assume it supports a new review mode without explicitly deciding that adaptation. |
| `pr/SKILL.md`, `codebase-design/DESIGN-IT-TWICE.md` | PR 37; design 30 | Replace hardcoded glossary discovery. |

## Decisions exposed during reconnaissance

This section preserves questions open when the inventory was written. The confirmed [consumer handoff resolution](issues/04-define-consumer-handoff.md#answer) now owns their disposition; the bullets below are not a list of remaining open decisions. Setup rerun behavior remains with its own ticket.

- The shared reference's exact filename/pointer and the on-demand review entry point await human confirmation. A plain shared procedure need not be a third code-review axis or a new skill.
- Skills own non-tracker tags, but their discovery/type/status conventions must be concrete before each affected skill is declared compatible. In particular, ADR metadata must not duplicate tag-authoritative state.
- Determine whether triage and its cross-effort rejected-work knowledge are omitted from the minimum compatible set or adapted. Map-local Out of scope is not automatically a replacement for that knowledge base.
- One active session per decision map does not itself decide whether implementation subagents can work in parallel. Avoid broadening or weakening it implicitly.
- Setup rerun behavior for existing `docs/agents/`, `CLAUDE.md`, and installed originals belongs to the setup-workflow ticket. Do not migrate this effort's bootstrap.

## Acceptance cases to carry into the handoff

- Invalid/missing configuration, inaccessible roots, boundary violations and unavailable shared reference produce actionable failures without alternate durable writes or a false completion report.
- Legacy `.scratch`, root glossary/ADR and `.out-of-scope` writes stop on incompatibility rather than being silently relocated.
- Note/tracker outputs obey resolved metadata, links, no-claim policy, state transitions and interrupted-update repair.
- Research/prototype/architecture/handoff producers preserve durable findings without requiring temporary source/report retention.
- Reference maintenance covers moves, symbol changes with stable paths, mixed historical/current notes, unresolved concerns, and outside-workflow reconciliation; absent flags are not freshness guarantees.

This inventory is supporting evidence, not a resolved policy, implementation plan, or assertion that all installed skills are compatible.
