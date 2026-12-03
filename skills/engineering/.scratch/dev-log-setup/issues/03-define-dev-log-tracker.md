# Define dev-log tracker states and relationships

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Blocked by: 01, 02
Map: [Design dev-log setup and shared conventions](../map.md)

Prerequisites:

- [Define project configuration and root safety](01-define-project-configuration.md)
- [Define note identity, properties, and Obsidian links](02-define-note-identity-and-links.md)

## Question

How will the dev-log express the tracker operations used by Wayfinder and implementation-ticket skills?

Decide representations for map membership, ticket type, open/closed state, assignment or claim, blocking, ordering, comments, and resolution. Define the exact frontier query and how a session claims a ticket before working. Decide whether a composite tag such as `wayfinder/grilling/open` is sufficient, how state transitions update tags/properties without stale contradictions, and how Wayfinder types remain distinct from implementation-triage roles.

Define links and update rules for a map's Decisions so far, scoped-out tickets, and resolution history. Address simultaneous sessions and file-sync conflicts honestly: decide what coordination is required rather than implying that editing Markdown guarantees atomic claims.

The answer must give representative map/ticket metadata, a lifecycle example, and plain-file procedures for create, fetch, claim, frontier, block, and resolve. No tracker implementation or live decision resolution is part of this ticket.

## Comments

This discussion preserves incremental agreements. The final human-confirmed contract under `## Answer` supersedes earlier proposals and statements that confirmation is pending.

### Confirmed workflow tags and relationships

- The human agreed that every Wayfinder decision ticket carries exactly one workflow tag combining type and open/closed state, for example `wayfinder/grilling/open`. Closing replaces that tag with `wayfinder/grilling/closed`; no separate `type` or `status` property duplicates it. The resolution explains whether the decision was answered or closed as out of scope. Claiming is separate from closing.
- The human agreed to frontmatter `map` (one quoted vault-qualified wikilink) and `blocked-by` (a list of quoted vault-qualified wikilinks). Membership and blockers are not inferred from directories or repeated in tags. Discover open child tickets from their `map` property; the map body indexes resolved decisions rather than maintaining a second list of open work.
- The human rejected multi-user ownership as unnecessary for a personal dev-log and agreed to omit claims entirely: no `claimed-by` property and no claim step in the future tracker. Initially use one active working session per map. Open, unblocked tickets form the frontier. This convention is not a lock and cannot stop independently started sessions from selecting the same ticket; parallel-session coordination is deferred until needed. The current bootstrap tracker still uses Matt's claim convention; this decision does not migrate it.
- The human agreed each decision ticket has a positive integer `order`, unique within its map. Take open, unblocked tickets in ascending order; gaps are allowed and closing does not renumber other tickets. Filenames stay descriptive and stable.
- The human agreed maps carry `wayfinder/map` without a separate open/closed state. A map is complete when no open decisions or in-scope fog remain.
- The human agreed a dependency clears when its ticket is closed. Missing links, circular dependencies, and contradictory workflow tags stop selection and require repair. If a blocker closes as out of scope, review dependants before proceeding: revise questions/dependencies or close them as appropriate rather than treating a discarded prerequisite as an answered question.
- The human agreed useful conversation notes append under `## Comments`, with the final outcome under `## Resolution`. Preserve the question/discussion, record the answer or scope-closure reason, and replace the open workflow tag with its closed counterpart. Add a named link and one-line gist to the map's Decisions so far for answered decisions or Out of scope for scope closures, never both. Later corrections explicitly supersede earlier outcomes rather than silently erasing rationale.
- The human accepted separate implementation-ticket lifecycle tags: exactly one of `ticket/open` or `ticket/closed`, distinct from Wayfinder decision workflow tags.
- After an explanation of triage, the human agreed implementation tickets require no triage tags and no automatic `needs-triage` default. Only `ticket/open` or `ticket/closed` is required for lifecycle; describe missing information or necessary human action in the ticket. Optional readiness/triage conventions may be introduced later if useful, but the five-role taxonomy is not imposed on this personal dev-log.
- The human agreed implementation tickets reuse `blocked-by` links, while `map` and `order` are required only on Wayfinder decision tickets. Implementation tickets may link specs/plans in the body; no additional grouping scheme is imposed.
- The human agreed interrupted ticket/map updates must be reported and repaired before selecting more work. If the ticket was closed with a resolution but map update failed, preserve that resolution and repair the map rather than reopening or claiming success. Missing or duplicate decision orders likewise block automatic next-ticket selection until repaired. File edits are not an atomic transaction.
- The human agreed material reconsideration normally creates a new linked decision ticket explicitly revisiting the old resolution, leaving history intact. Small corrections append a dated clarification to the original.
- Complete contract awaits final human confirmation. This is a discussion record, not a ticket resolution.

## Answer

The human confirmed the complete contract after the live grilling exchange. This defines the future personal dev-log tracker; it does not migrate the current bootstrap tracker or implement automation.

### Workflow tags and metadata

| Artifact | Required workflow metadata |
| --- | --- |
| Map | `wayfinder/map`; no separate completion status |
| Decision ticket | Exactly one `wayfinder/<type>/open` or `wayfinder/<type>/closed` tag; a `map` link; a positive integer `order` unique within that map |
| Implementation ticket | Exactly one `ticket/open` or `ticket/closed` tag; no mandatory triage tags |

Decision types are `research`, `prototype`, `grilling`, and `task`. Frontmatter tags are authoritative. Do not duplicate type/state in separate `type` or `status` properties. Common tags and configured frontmatter defaults still follow the resolved note contract.

Example decision ticket:

```yaml
tags:
  - project/engineering-skills
  - wayfinder/grilling/open
map: "[[Dev Logs/My Project/Design setup|Design setup]]"
order: 3
blocked-by:
  - "[[Dev Logs/My Project/Choose storage|Choose storage]]"
```

Example map:

```yaml
tags:
  - project/engineering-skills
  - wayfinder/map
```

These are frontmatter examples, not a mandatory directory layout. The decision note's body retains its readable heading and question; the map retains Destination, Notes, Decisions so far, Not yet specified, and Out of scope.

Implementation tickets reuse `blocked-by` links, but do not require `map` or `order`. Specs/plans may be linked in the body. No `needs-triage` default or five-role triage taxonomy is imposed; describe missing information and necessary human action in the ticket. Optional triage/readiness conventions may be added later if useful.

### Selection and coordination

- No claims, assignment/ownership field, or claim step in the future tracker. Initially use one active working session per map. This is a convention, not a lock; it cannot prevent independently started sessions from selecting the same ticket.
- Discover child tickets by their actual `map` link, not directory placement. The frontier is the open children for which every linked blocker is closed. Select the lowest `order`.
- Order values must be positive integers unique within the map. Gaps are allowed; closure does not renumber other tickets or rename files.
- Missing links, circular dependencies, contradictory workflow tags, and missing/duplicate decision orders require repair before automatic selection. Do not guess at a broken graph.
- A dependency clears when its ticket closes. When a blocker closes as out of scope, review its dependants before proceeding: revise questions, replace dependencies, or close affected tickets as appropriate. Closure does not imply the original question was answered.

### Plain-file lifecycle

1. **Create:** create a separate note with the required tags, heading, and question/work description. Decision tickets have `map` and `order`. Create target notes before wiring dependency links in a second pass.
2. **Fetch:** follow the actual note path/link. Discover children through `map`; apply the agreed root-scoped recursive discovery and vault-qualified linking rules.
3. **Claim:** omitted by design; use the single-active-session convention.
4. **Frontier:** validate relationships/order/state, filter open children with closed blockers, and choose the lowest order.
5. **Block:** record quoted vault-qualified links in `blocked-by`.
6. **Discuss:** append useful conversation under `## Comments`, preserving the question and useful discussion.
7. **Resolve:** record the outcome under `## Resolution`, then replace the open workflow tag with its closed counterpart. Explain whether it was answered/completed or closed without proceeding, including scope-closure reasons.

A decision lifecycle is `wayfinder/grilling/open` → `wayfinder/grilling/closed`. An implementation lifecycle is `ticket/open` → `ticket/closed`. Neither lifecycle needs a claimed/in-progress state initially.

### Map indexing, scope, and history

- Answered decisions get a named link and one-line gist under the map's Decisions so far. Detail lives only in the ticket.
- Scope closures get a named link and explanation under Out of scope instead, never both sections. Review affected dependants as described above.
- Do not maintain a duplicate list of open tickets in the map body. A map is complete when no open decisions or in-scope fog remain; it has no separate open/closed status.
- Material reconsideration normally creates a new linked decision ticket explicitly revisiting the old resolution. Preserve the original outcome and rationale. Small corrections append a dated clarification rather than silently rewriting history.

### Interrupted updates and limitations

Ticket closure and map indexing are ordinary file edits, not an atomic transaction. Report partial completion and repair inconsistencies before selecting more work. If closure with its resolution succeeded but map update failed, preserve that resolution and repair the index rather than reopening the ticket merely because the index update failed.

The current `.scratch/` bootstrap continues using Matt's `Status:` and `## Answer` conventions, including its claim step. Future consuming skills must adopt this decision explicitly rather than assume it changes the installed Wayfinder automatically. Parallel sessions on one map, atomic claims/locking, and hosted tracker synchronization are not supported by this initial contract.

No tracker automation, vault writes, or in-app tests were performed. This ticket's deliverable is the confirmed design and the handoff to consumer adaptation, Bases views, and the setup workflow.



### Clarification (2026-11-28): spec link on implementation tickets

Implementation tickets now carry an optional quoted `spec` link in frontmatter instead of linking their spec only in the body, so a spec's tickets are found the same way a map's are. Revises "Specs/plans may be linked in the body" above; `map` and `order` remain decision-ticket only.
