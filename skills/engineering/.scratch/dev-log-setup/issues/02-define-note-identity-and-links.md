# Define note identity, properties, and Obsidian links

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Blocked by: 01
Map: [Design dev-log setup and shared conventions](../map.md)

Prerequisites:

- [Define project configuration and root safety](01-define-project-configuration.md)

## Question

How should skills create, find, and link notes beneath the configured root without relying on a prescribed folder taxonomy?

Decide the minimum shared note properties, where tags live, how titles and filenames relate to identity, whether stable identifiers are needed, and how wikilinks remain unambiguous across the vault. Address same-title notes, renames, aliases, and links between maps, tickets, decisions, and their source code or repository. Decide how agents discover relevant notes recursively within the root while leaving unrelated vault content alone.

Skills retain ownership of any internal layout and their own workflow tags. Decide the boundary between common note properties and skill-owned properties, including any rule needed for tags and properties to agree. This ticket owns note metadata, not the project configuration schema or the detailed tracker lifecycle.

The answer must include a small linked-note example and explicit collision/rename behavior. No notes in a real vault are to be created or moved while resolving this ticket.

## Comments

The following discussion records incremental agreements. The final human-confirmed resolution is under `## Answer`; it supersedes earlier statements that a subsequently settled choice remains open.

### Requested configuration extension

The human requested support in `dev-log.yaml` for additional frontmatter properties. YAML supports a mapping for these values; no separate format is necessary. This changes the prior minimal-schema assumption that only `root` and `tags` are permitted. The human subsequently agreed to an optional `frontmatter` mapping whose entries are defaults when creating new notes. Existing note values and explicit skill-owned values are not overwritten; changes do not bulk-rewrite old notes. Reject `frontmatter.tags`: top-level `tags` is the only source of common tags and still merges with skill-owned tags. The human also confirmed property values may be text, numbers, booleans, and lists of strings (including quoted dates and wikilinks), but not nested objects or template expressions/automatic date substitution. Defaults apply by whole property: an explicit skill-owned value wins in its entirety, including lists, rather than merging with a configured default. Only tags have special combining behavior. The human confirmed path-based note identity without universally required UUIDs or numeric IDs. Use descriptive filenames, never overwrite a collision, and keep the filename stable when only the readable title changes. Deliberate renames must preserve incoming links; agents cannot assume external filesystem edits receive automatic link repair.

The human also confirmed every managed Markdown note has a frontmatter `tags` list and first-level heading. Frontmatter tags are authoritative for classification/workflow; inline hashtags in prose do not independently change state. Configured defaults and skill-specific properties are added as needed. No universally required `id`, `title`, timestamps, author, or skill property. Exact link paths, collision behavior, scoped discovery, and rename procedures remain open. This accepted extension amends the earlier root/tags-only configuration schema; the prior resolution now links here for its authoritative detail.

### Filename collisions and vault-qualified links

- The human agreed that skills choose descriptive filenames and check an occupied path before creating anything. Reuse/update only when it is the intended existing note; a genuinely different note gets a descriptive qualifier. Similar titles are not proof of identity. If the distinction is unclear, ask rather than merge or overwrite.
- Generated wikilinks use the full path from the vault root and the readable title as display text, for example `[[Dev Logs/My Project/Choose storage|Choose storage]]`.
- Locate the vault boundary by checking the configured root and its ancestors for an `.obsidian` directory. Check directory locations, not unrelated note contents. If no unique vault boundary can be established, stop and ask rather than guess. This avoids adding another configuration field. Exact scoped discovery and rename procedures remain open.

### Scoped discovery, renames, aliases, and code references

- The human agreed to recursive Markdown discovery beneath the configured root using frontmatter tags/properties and links, not folder names. Do not follow symlinks outside the root or inspect unrelated vault notes. Common tags do not replace the root boundary.
- Agents avoid renaming/moving existing notes by default. If requested, identify affected links and explain the repair scope before proceeding. Ask before inspecting unrelated vault notes to preserve incoming links; do not assume external renames trigger Obsidian repairs.
- Optional aliases provide alternate names; links still target actual vault-qualified paths with readable display text, not aliases alone.
- Code references use repository-relative paths, supplemented by remote URLs and commit references when available. Do not treat source files outside the vault as vault notes. No mandatory remote or additional configuration field.
- The human raised an unresolved requirement: detect references made stale by refactors, and asked whether Bases can provide this mechanism. Investigate platform capabilities before choosing a freshness model or claiming automatic detection. The human confirmed historical evidence and current guidance have different freshness semantics: preserve commit-pinned historical evidence as a statement about that revision; current guidance must be checked when the referenced area changes. This does not yet settle metadata, checking triggers, or what Bases can detect.

### Bases and stale code references: research findings

The [official Bases syntax documentation](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Bases%20syntax.md) scopes views to files in the vault and describes filters over stored file/note properties and formulas. The [Functions inventory](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Functions.md) documents local file/link operations but no external repository or code-symbol freshness validator. This is a documented-capability limit, not proof that extensions could never implement one. A Base can surface a review state recorded in note properties; it is not, by itself, evidence that current code references have been checked. No in-app tests were performed.

The human accepted both checking workflows: skills changing code check current dev-log references to affected files/symbols before reporting completion, repair straightforward paths, review meaning, and flag unresolved guidance; an on-demand reconciliation checks changes made outside the skills. A Base may surface the resulting review queue; its design remains with the Bases ticket. Reference-review state must be independent of implementation-ticket status. The human accepted optional `code-paths` as a list of repository-relative files for guidance about current code; the body names symbols and explains the relationship. Historical evidence identifies its revision alongside the reference, and mixed notes distinguish historical from current references. Checkers also inspect body references; structured paths reduce misses but do not guarantee completeness.

The human accepted optional boolean `code-review-needed`. Set it true for an unresolved freshness concern and explain the concern in the note. Clear it only after all recorded concerns are reviewed. Absent/false means no outstanding concern is recorded, not a guarantee that a note is current. This state is independent of ADR acceptance or implementation-ticket status. Exact checking coverage and downstream adaptation details remain for the consumer handoff; no checker or Base has been implemented. Historical-versus-current semantics are already confirmed.

### Property type documentation checked

The [official Properties documentation](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Editing%20and%20formatting/Properties.md) lists text, list, number, checkbox, date/date-time, and tag types; nested properties are not supported by the normal property editor. A property name has the same assigned type across the vault. Configured defaults do not imply permission to change vault-global property type settings. No in-app tests were performed.

### Official linking documentation checked

- [Internal links](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Linking%20notes%20and%20files/Internal%20links.md): folder-qualified wikilinks use paths from the vault root; `[[Target|Display text]]` separates target from presentation. Obsidian offers automatic internal-link updates on rename, but the cited material does not establish behavior for external filesystem renames or all reference types.
- [Aliases](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Linking%20notes%20and%20files/Aliases.md): alternate names belong in the `aliases` list; generated links still target the actual note with display text, rather than relying on an alias alone as the destination.
- [Properties](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Editing%20and%20formatting/Properties.md): internal links in YAML text/list properties must be quoted.
- No verified deterministic resolution rule for duplicate basenames was established. Do not assume agents editing files outside Obsidian receive automatic link repair. No in-app tests were performed.
- These are platform findings, not initial policy decisions. Subsequent human agreements above settle path-based identity, frontmatter defaults, required tags/heading, and vault-qualified links using vault-boundary discovery.

## Answer

The human confirmed this complete resolution after the live grilling exchange. This is a design contract; no real vault notes, checker, Base, or skill implementation were created.

### Configuration extension and note properties

`dev-log.yaml` gains an optional `frontmatter` mapping, explicitly extending the earlier root/tags-only schema:

```yaml
root: "~/Documents/My Vault/My Project"
tags:
  - "project/engineering-skills"
frontmatter:
  project: "engineering-skills"
  team: "platform"
```

- Configured properties supply defaults when creating new notes. Apply defaults by whole property: explicit skill values win, including lists. Do not overwrite existing note values or bulk-update old notes when configuration changes.
- Values support text, numbers, booleans, and lists of strings, including quoted dates and wikilinks. No nested objects or template evaluation/automatic date substitution.
- Reject `frontmatter.tags`. Top-level common tags combine with skill-owned tags under the previously agreed case-insensitive deduplication rule; other properties do not receive special list merging.
- Every managed Markdown note has a frontmatter `tags` list and a first-level heading. No universally required UUID/numeric ID, title property, timestamp, author, or skill property.
- Frontmatter tags are authoritative for classification/workflow. Inline hashtags in prose do not independently change state. Configured defaults and skill-owned properties are added as needed.
- Internal links stored in YAML must be quoted. Existing vault-global property type settings are not permission to change those settings automatically.

### Identity, collisions, and discovery

- A file path identifies a note. Use descriptive filenames and keep the filename stable when only the readable heading changes.
- Check an occupied path before writing. Reuse/update only the intended existing note; give a genuinely different note a descriptive qualifier rather than overwrite. Similar titles do not prove identity. Ask when the distinction is unclear.
- Discover Markdown recursively beneath the configured root, using frontmatter properties/tags and links rather than folder names. Do not follow symlinks outside the root or inspect unrelated vault notes. Common tags help filtering but do not replace the root boundary.
- Establish the vault boundary by checking the configured root and its ancestors for an `.obsidian` directory, without inspecting unrelated note contents. If no unique vault boundary can be established, stop and ask rather than guess. No additional configuration field is introduced.

### Wikilinks, aliases, and renames

- Generated wikilinks target the actual full path from the vault root and use readable display text: `[[Dev Logs/My Project/Choose storage|Choose storage]]`.
- Aliases are optional alternate names, not a second identity system. Do not generate links whose destination relies on an alias alone.
- Avoid moves/renames by default. If requested, establish affected incoming links and explain the repair scope before proceeding. Ask for broader access if preserving links requires inspecting unrelated vault notes. Do not assume Obsidian automatically repairs filesystem changes made by an agent outside the app.

For a configured root at `Dev Logs/My Project` inside a vault, a small linked pair is:

**`Choose storage.md`**

```markdown
---
tags:
  - project/engineering-skills
  - adr/accepted
project: "engineering-skills"
---

# Choose storage

Evidence: [[Dev Logs/My Project/Storage findings|Storage findings]]
```

**`Storage findings.md`**

```markdown
---
tags:
  - project/engineering-skills
  - research
project: "engineering-skills"
---

# Storage findings

Informs [[Dev Logs/My Project/Choose storage|Choose storage]].
```

The example names/layout are illustrative, not a folder taxonomy; the example tags are not a finalized skill-tag catalogue. Skill-specific map/ticket relationships and lifecycle tags remain with the tracker decision.

### Code references and freshness

- Reference source using repository-relative paths, supplemented by repository URLs and commit references when available. Source outside the vault is not a vault note. No mandatory remote URL or extra project-configuration field is required.
- Preserve historical evidence against its revision. Guidance intended to describe current code must be checked when the referenced area changes. A note containing both distinguishes them explicitly.
- Current guidance may list repository-relative files in optional `code-paths`; its body identifies symbols and explains the relationship. Checkers also inspect body references rather than assuming structured paths are complete.
- Adapted code-changing skills check current dev-log references to affected files/symbols before reporting completion. Repair straightforward path changes, assess the meaning of affected guidance, and flag concerns that cannot confidently be validated. Path repair alone does not validate meaning.
- Provide an on-demand reference review to reconcile changes made outside the adapted skills. No background watcher or automatic semantic-validity guarantee is required.
- Set optional boolean `code-review-needed: true` for unresolved freshness concerns and explain the concerns in the note. Clear the flag only after reviewing all recorded concerns. Absent/false means no outstanding concern is recorded, not guaranteed freshness.
- Reference-review state is independent of implementation-ticket status or ADR acceptance. Bases can surface the recorded review queue; they are not the external code/reference checker or a second state store.

### Handoff and limits

The consumer-handoff ticket owns the concrete downstream adaptation list, checking coverage/acceptance criteria, and the on-demand review entry point. The Bases ticket owns view generation/ownership and view validation. These tickets consume this decision instead of duplicating or silently changing it.

Official sources checked: [Properties](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Editing%20and%20formatting/Properties.md), [Internal links](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Linking%20notes%20and%20files/Internal%20links.md), [Aliases](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Linking%20notes%20and%20files/Aliases.md), [Bases syntax](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Bases%20syntax.md), and [Bases functions](https://raw.githubusercontent.com/obsidianmd/obsidian-help/master/en/Bases/Functions.md). No in-app tests were performed. No guarantee is made that every semantic change or unstructured reference can be detected.

### Clarification (2026-11-27): date and time placeholders

A real setup run in `dispersion` showed the vault records a per-note `created` date and time, which fixed defaults cannot express. The user approved limited placeholders, revising the "no template evaluation/automatic date substitution" rule above: `frontmatter` strings may contain `{{date}}` (`YYYY-MM-DD`) and `{{time}}` (`HH:mm`), replaced with local values when a note is created. Any other `{{...}}` is invalid. All other defaulting rules are unchanged.
