---
name: distill
description: Distil transferable knowledge from an Obsidian vault's dev logs into concept pages, one topic per session, and trim the logs to link to those pages. Use when the user wants to mine `pages/dev_logs/` for recurring learning, write or extend notes in `pages/` from it, or reduce dev-log verbosity.
---

Dev logs live in `pages/dev_logs/<project>/`. Concept pages live flat in `pages/`. This skill moves transferable knowledge from the logs into concept pages and trims the logs to link to them. Transferable knowledge holds true across projects, such as a protocol, formula, standard or technique. Measurements, decisions, revisions, code paths and evidence stay in the logs.

Each session handles one topic. The Ledger at `pages/dev_logs/Distillation ledger.md` records progress across sessions in the format given in [FORMATS.md](./FORMATS.md).

## Invocation

`/skill:distill [argument]`

| Argument | Mode |
|---|---|
| none | Discover across all projects |
| `project:<name>` | Discover within that project |
| a topic name | Start at Fan out |
| `ledger` | Review Candidates and Rejected with the user |

Every mode starts by reading the Ledger. Create it from FORMATS.md when it is missing.

## 1. Discover

Spawn one `scout` subagent per project directory in parallel, each with the scout brief from FORMATS.md. Scouts read every log, including ADRs. The main session reads only their reports.

Merge the reports, drop topics listed in Done or Rejected, and rank the rest by

1. distinct projects
2. log count
3. lines of generic explanation available to trim, which also breaks ties
4. absence of an existing page, with a merge target as a small plus

Present the top three with their projects, log count, example logs, trim volume and any existing page. The user picks one. Record each topic the user rejects in Rejected with the reason.

## 2. Fan out

Read the chosen topic's logs in full. Mark each passage that explains the concept generically and each adjacent concept it relies on.

## 3. Check existing pages

Search `pages/*.md` by fuzzy title, by abbreviation as in `Full Name (ABBR).md`, and by the topic's key terms in content. Show each partial match and let the user choose between merging and a new page.

## 4. Draft

### Scope

- One main page.
- Up to two sibling pages, each required by a trim whose passage explains both concepts together.
- Any number of edits to existing pages, each tagged with its reason.
  - (a) A trim needs it.
  - (b) The main page depends on a fact the page lacks.
  - (c) It resolves a contradiction found in the logs.
- Remaining adjacent concepts go to the Ledger as Candidates.

### New pages

- Use the frontmatter from `templates/page_template.md` with `dg-publish: false`, the actual local date and time, and tags from the vault's existing vocabulary.
- Follow the heading pattern of the closest existing page and link to related pages.
- Apply the `humanizer` rules before review.

### Merges

- Add content under matching headings or in a new section.
- Keep the user's existing text and the page's `dg-publish` value as they are.
- Present contradictions to the user for a decision.

### Every page

- Keep content generic, free of project names, organisations, internal repos, paths, hostnames, people and project numbers. Generic worked examples are welcome.
- Links point one way, from logs to pages.
- Carry over external citations from `- research` notes.
- Mark each general claim lacking a source as `unverified` and offer an optional primary-source check with `web_search`.

Show all drafts together in the page review format, with ⚠ published on pages that have `dg-publish: true`. Write the pages once the user approves.

## 5. Trim the logs

Present every proposed log edit in one log trim review. The user approves the batch and may exclude individual logs.

- Replace generic explanation with a self-contained sentence that keeps the project consequence and its numbers, e.g. "Loss follows the [[Pure ALOHA]] collision model, so at 53 tags in range it is ≈10%."
- Link the concept inline, or with a footnote where a link would break the sentence. Name footnotes by page slug, such as `[^pure-aloha]`.
- Trim generic content from `- research` notes, replacing it with a link, and keep their question, the citations behind project claims, and the uncertainty sections.
- Leave ADRs and all dev-log frontmatter unchanged.

Apply the approved edits.

## 6. Close

Update the Ledger with a Done entry, new Candidates with the reason each was deferred, and any newly Rejected topics. Suggest the top remaining candidate and end the session. Committing and syncing stay with the user.
