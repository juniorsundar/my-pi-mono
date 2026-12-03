# Choose Bases views and their ownership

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

Should setup create Obsidian Bases, leave them to individual skills, or only document how users can add them? If generated views are useful, which minimal views and what ownership/update rules belong in the setup contract?

Evaluate concrete candidates such as open Wayfinder tickets and accepted ADRs against the resolved metadata and tracker model. Include the reference-review queue required by the resolved [note identity and reference-freshness contract](02-define-note-identity-and-links.md#code-references-and-freshness); decide its Base/view policy using that contract, without treating Bases as an external repository checker. In particular, absence from a review queue must not be presented as guaranteed freshness. Decide placement beneath the root without imposing a folder taxonomy, how common/project tags constrain views, and how reruns preserve user customizations. Markdown notes remain authoritative; a Base must not become a second workflow-state store.

Use the resolved [personal dev-log tracker contract](03-define-dev-log-tracker.md#answer) for state/type tags, map/dependency links, and decision ordering. Distinguish an open-ticket list from a true unblocked frontier; verify whether the chosen view can express blocker completion rather than implying every open ticket is takeable. Do not add assignment, claim, or mandatory triage columns as required metadata.

Verify any Obsidian syntax or behavior the decision relies on against official documentation using a research subagent as needed. If feasibility needs a separate investigation, surface a research ticket instead of guessing.

The answer must specify the chosen policy and, only if generation is chosen, the minimum view requirements and validation criteria. This is a human-in-the-loop decision; do not generate production Bases or resolve it autonomously.

## Comments

This discussion preserves incremental agreements. The final human-confirmed contract under `## Answer` supersedes statements that confirmation remains pending.

### Confirmed generation and ownership policy

- Setup offers one optional `.base` with multiple views directly beneath the dev-log root; workflows remain usable through Markdown without Bases. Individual skills maintain notes/properties rather than generate separate dashboards by default.
- After creation, the Base belongs to the user. Reruns preserve it unless the human explicitly approves replacement/update; filename collisions require inspection and confirmation rather than assumed ownership.
- The human accepted both proposals: setup offers one optional multi-view dashboard under the root; Markdown workflows remain independent of Bases. The created Base is user-owned and preserved on reruns unless an update/replacement is explicitly approved. The following view and scope choices were subsequently confirmed; concrete syntax and generation validation remain open.

### Confirmed initial views and filtering boundaries

- The human accepted four initial table views: Maps (`wayfinder/map`); Open decisions (open Wayfinder decision tags, grouped by map and sorted numerically by `order`); Open implementation work (`ticket/open`); References needing review (`code-review-needed: true`).
- Defer accepted-ADR views until domain modeling defines its exact skill-owned convention; setup must not guess it.
- Open decisions displays `blocked-by` but does not claim to be a frontier. The agent validates dependencies, ordering, and graph consistency before selecting work. The dashboard is a browsing aid, not permission to start every visible ticket.
- Restrict every view to Markdown beneath the configured dev-log root. Common tags can be filters but are not required for inclusion, so empty common tags and older notes remain supported. Workflow filters use frontmatter values, not incidental inline hashtags.
- The human accepted the validation/support boundary: template support requires in-app tests for recursive root isolation, exclusion of other projects, frontmatter versus misleading inline tags, membership in all four views, map grouping/numeric order/displayed blockers, boolean reference-review filtering, and rerun preservation. Setup then validates project-specific paths and generated YAML. Report inability to safely generate a dashboard separately; Markdown setup can succeed without a Base. Do not silently substitute broader tag filters or call an untested dashboard validated.
- The human rejected the generic `Dev-log.base` default in favor of a filename related to the project name. Keep the Base directly under the root and preserve existing files; the human then confirmed `<project-name> dev-log.base`, initially suggested from the repository directory name and editable during preview (for example `engineering-skills dev-log.base`). Do not add a project-name YAML field or derive identity from common tags. Repository moves/renames do not automatically rename the user-owned Base; reruns inspect existing dashboards before proposing another. All proposed branches are agreed; the complete contract awaits final confirmation before resolution.

### Official documentation findings

Checked the official [Bases syntax](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Bases%20syntax.md) and [Views](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Views.md) sources, plus a research subagent's [Functions](https://help.obsidian.md/bases/functions)/[Formulas](https://help.obsidian.md/bases/formulas) findings:

- One YAML `.base` supports several views; global and view filters are combined with AND. The unfiltered scope is the vault, so project-root constraints must not be omitted for a subfolder root.
- `file.inFolder()` is documented as recursive. No special vault-root sentinel was verified; if the dev-log root is the vault root, default vault scope is sufficient rather than guessing a sentinel.
- `file.tags` and `file.hasTag()` include content tags, so they cannot be assumed to enforce the agreed frontmatter-only workflow authority. Note properties refer to YAML frontmatter, but actual filtering of `note.tags` and hyphenated property access require validation.
- Views support sorting/grouping; the syntax example's `order` lists displayed properties, not proof of ticket row sort order. Verify numeric row sorting separately during implementation.
- Cross-file property lookups/rollups are documented, with refresh caveats when only a linked note changes. Missing-link and dependency-graph validation were not established. Do not label an open-ticket list as a true validated frontier without additional proof.
- Table views are sufficient candidates; geographic Map view/plugin findings are irrelevant to Wayfinder decision maps.
- No in-app validation, Base generation, or vault inspection was performed. These are capability findings, not policy choices.

## Answer

The human confirmed the complete Bases policy after the live grilling exchange. This resolution specifies optional generation, view requirements, ownership, and acceptance checks; it does not create a Base or claim in-app validation.

### Creation, naming, and ownership

- Setup offers one optional `.base` dashboard with several views, directly beneath the configured dev-log root. Markdown workflows remain usable without Bases. Individual skills maintain notes/properties rather than generate separate dashboards by default.
- Propose `<project-name> dev-log.base`, initially using the repository directory name and allowing edits during preview. For this project, the suggestion is `engineering-skills dev-log.base`. No extra project-name YAML field or dashboard directory is required; do not derive the name from common tags.
- After creation the Base is user-owned. Preserve customizations on reruns unless the human explicitly approves an update or replacement.
- Inspect existing dashboards before proposing another. An occupied filename is not permission to overwrite or assume setup ownership. Repository moves/renames do not automatically rename the user-owned Base.

### Initial table views

| View | Membership and behavior |
| --- | --- |
| Maps | Markdown notes whose frontmatter tags include `wayfinder/map`. |
| Open decisions | Open Wayfinder decision tickets under the resolved type/state tag convention, grouped by `map`, sorted numerically by `order`, displaying `blocked-by`. |
| Open implementation work | Markdown notes whose frontmatter tags include `ticket/open`. |
| References needing review | Markdown notes with boolean `code-review-needed: true`. |

Accepted-ADR views are deferred until domain modeling defines its exact skill-owned tag convention; setup must not invent one.

### Scope, authority, and interpretation

- Restrict every view to Markdown beneath the configured dev-log root, including nested notes and excluding other projects. The root is the boundary; no mandatory note folder taxonomy is imposed.
- Common/project tags may be used for filtering but are not required for inclusion. Empty configured common tags and older notes without newly configured tags must still work.
- Workflow filters use frontmatter values, not incidental inline hashtags. Do not substitute broad `file.hasTag()` behavior where it would include body-only workflow examples contrary to the authoritative-frontmatter contract.
- Open decisions is a browsing list, not a validated frontier or permission to start every visible ticket. The agent still validates blockers, ordering, and graph consistency before selecting work. Do not add cached readiness state just to make the dashboard appear authoritative.
- Reference-review flags record unresolved concerns. Absence from that queue does not guarantee freshness. Bases display note data; they are neither a separate workflow-state store nor an external code/reference validator.
- No assignment, claim, or mandatory triage fields are introduced for these views.

### Validation and generation failure

Before claiming template support, test the template in Obsidian against representative notes for:

- Recursive project-root isolation and exclusion of unrelated projects, including nested notes.
- Authoritative frontmatter tags versus misleading inline workflow tags.
- Correct membership of all four views, including open/closed decision types and implementation tickets.
- Map grouping, numeric ticket ordering, and displayed blocker links. Displayed-column `order` in Base syntax must not be mistaken for numeric row sorting.
- Boolean reference-review filtering without suggesting absent/false means validated freshness.
- Preservation of user customizations and existing dashboards on reruns.

Setup additionally validates the project-specific paths and generated YAML. If safe generation is unavailable, report dashboard status separately: Markdown setup may still succeed without a Base. Do not silently broaden filters, overwrite customizations, or describe untested behavior as validated.

Concrete filter/sort syntax remains an implementation detail subject to these acceptance checks. Official [Bases syntax](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Bases%20syntax.md), [Views](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Views.md), [Functions](https://help.obsidian.md/bases/functions), and [Formulas](https://help.obsidian.md/bases/formulas) were consulted. Their capability and refresh limitations informed the deliberately non-frontier view policy. No Base was generated, no vault was inspected, and no in-app tests were performed in this planning session.



### Clarification (2026-11-28): ADR view unblocked

Domain modeling now tags ADRs `adr/proposed|accepted|deprecated|superseded`. An "Accepted ADRs" view filters frontmatter `adr/accepted`. It joins the dashboard requirements once generation is supported and tested.

### Clarification (2026-11-28): generation enabled

The required in-app tests ran in Obsidian 1.15.1 on the user's vault through the Obsidian CLI and passed: frontmatter-only filtering, recursive root, project isolation, numeric sorting, grouping, boolean filtering and user-customization preservation. Remaining gaps are in `TESTING.md`. Setup now offers the dashboard from `skills/setup-dev-log/dashboard-template.base` with the four agreed views. Filters use `note.tags.contains(...)` for frontmatter-only tags, `file.inFolder(<vault-relative root>)` for recursive isolation, and `note["code-review-needed"] == true`. The accepted-ADR view noted earlier was not added; it can be added once a need for it shows up.
