---
name: research
description: Investigate a question against high-trust primary sources and save the cited findings to the project's dev-log. Use when the user wants a topic researched, docs or API facts gathered, or reading legwork delegated to a background agent.
---

Start a **background agent** with a fresh context window to do the research, so you keep working while it reads. Give it the question, the project directory, and exact paths to the prompting note and relevant ADRs or other required project context. If a required path is unknown, find it before delegation.

Its job:

1. Investigate the question against **primary sources**: official docs, source code, specs, first-party APIs. Trace every claim to the source that owns it.
2. Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). If the project has no `dev-log.yaml`, return the findings in the reply, say they were not saved, and point to `/setup-dev-log`.
3. Write one note beneath the dev-log root with a descriptive filename, the project's common `tags` plus `research`, and all `frontmatter` defaults with placeholders filled in. When the research serves a ticket or decision, add `for:` with a link to that note.
4. Before saving, read every required project note and check each claim against its cited source. Qualify comparisons to the examples actually examined; distinguish evidence from inference and recommendations. Use the actual local date and time, never placeholders. If required context, evidence or timestamp is unavailable, report the blocker to the lead and do not publish a final note or recommendation. In the note, state the question, the findings with a source link on each claim, and what remains uncertain. Quote a source only where a claim depends on its exact wording.

```md
---
tags:
  - research
for: "[[Dev Logs/My Project/Choose storage|Choose storage]]"
---

# SQLite write concurrency

**Question:** Can SQLite handle concurrent writers from two processes?

## Findings

- One writer at a time per database; other writers wait for the lock ([SQLite: File Locking](https://sqlite.org/lockingv3.html)).
- WAL mode lets readers proceed during a write ([SQLite: WAL](https://sqlite.org/wal.html)).

## Uncertain

- Behaviour on network filesystems was not tested.
```

When the background agent reports back, give the user the note's path and a one-line summary. If the research served a ticket or decision, link the research note from it.
