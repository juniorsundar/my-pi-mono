---
name: to-tickets
description: Break a plan, spec, or the current conversation into tracer-bullet implementation tickets in the project's dev-log, each linking the tickets that block it.
disable-model-invocation: true
---

# To Tickets

Break a plan, spec or conversation into **implementation tickets**: tracer-bullet vertical slices, each listing the tickets that **block** it.

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). Its Tracker section defines implementation tickets. If the project has no `dev-log.yaml`, give the approved breakdown in the reply, say it was not saved, and point to `/setup-dev-log`.

## Process

### 1. Gather context

Work from the conversation. If the user names a spec or other note, read it in full.

### 2. Explore the code

If you have not already, explore the code to understand its current state. Use the vocabulary of the glossary notes (tagged `glossary`) in ticket titles and descriptions, and respect accepted ADRs (tagged `adr/accepted`) in the area you are touching.

Look for prefactoring that makes the work easier: make the change easy, then make the easy change.

### 3. Draft vertical slices

<vertical-slice-rules>

- Each slice cuts a narrow but complete path through every layer (schema, API, UI, tests): vertical, never a horizontal slice of one layer.
- A finished slice can be demoed or verified on its own.
- Each slice fits in one fresh context window.
- Prefactoring comes first.

</vertical-slice-rules>

Give each ticket its **blockers**: the tickets that must be finished before it can start. A ticket with no blockers can start at once.

**Wide refactors use expand–contract.** A wide refactor is one mechanical change (renaming a column, retyping a shared symbol) whose blast radius spans the codebase, so a single edit breaks every caller at once and no vertical slice stays green. Sequence it in three stages:

1. **Expand:** add the new form beside the old, so nothing breaks.
2. **Migrate:** move callers over in batches sized by blast radius (per package or directory), each batch its own ticket blocked by the expand, with CI green after each batch because the old form still exists.
3. **Contract:** delete the old form once no caller remains, in a ticket blocked by every migrate batch.

When batches cannot stay green alone, keep the sequence but put them on a shared integration branch, all blocking a final integrate-and-verify ticket that is the first point where green is promised.

### 4. Review the breakdown with the user

Present the breakdown as a numbered list, in dependency order. For each ticket show:

- **Title**
- **Blocked by**: the tickets that gate it, if any
- **What it delivers**: the end-to-end behaviour it makes work

Ask the user:

- Does the granularity feel right, or is it too coarse or too fine?
- Does each ticket depend only on tickets that genuinely gate it?
- Should any tickets be merged or split?

Revise until the user approves the breakdown.

### 5. Save the tickets

Write each approved ticket as its own note beneath the dev-log root, with a descriptive filename, the project's common `tags` plus `ticket/open`, and all `frontmatter` defaults with placeholders filled in. When the tickets come from a spec, add `spec:` with a link to it. Create every ticket first, then add `blocked-by` links in a second pass. The source note stays unchanged.

```markdown
---
tags:
  - ticket/open
spec: "[[Dev Logs/My Project/Gift cards spec|Gift cards spec]]"
blocked-by:
  - "[[Dev Logs/My Project/Issue gift card codes|Issue gift card codes]]"
---

# Redeem a gift card at checkout

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2
```

Describe the work in prose, without file paths or code, which go stale quickly. When a prototype produced a snippet that states a decision more precisely than prose (a state machine, reducer, schema or type shape), include its decision-rich part, say it came from a prototype, and link the prototype's findings note.

Finish by listing the tickets in dependency order, with the ones that can start now marked.
