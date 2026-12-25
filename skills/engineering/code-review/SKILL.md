---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along three axes: Standards (repo conventions), Spec (requirements), and Distillation (simplest maintainable tests preserving meaningful behaviour). Runs reviews in parallel subagents and reports them separately. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."
---

Three-axis review of the diff between `HEAD` and a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating ticket or spec?
- **Distillation**: do the test changes preserve meaningful behavioural guarantees with the simplest maintainable suite?

All three axes run as **parallel subagents** (`code-reviewer-standards`, `code-reviewer-spec`, `code-reviewer-tests`), each with a fresh context, so they don't pollute each other; this skill resolves their inputs and aggregates their reports.

Specs and tickets live in the project's dev-log. Read `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`) to find them.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

Capture the diff command once: `git diff <fixed-point>...HEAD` (three-dot, so the comparison is against the merge-base). Also note the list of commits via `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, not inside the parallel reviewers.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. A ticket, spec or path the user names.
2. A dev-log ticket or spec named in the branch or commit messages. For a ticket, also read the spec its `spec` property links to.
3. A note tagged `spec` in the dev-log that matches the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, skip the **Spec** reviewer and report "no spec available" under that axis.

### 3. Spawn the reviewers in parallel

Each axis has its own agent definition carrying its brief, rules and report format; the reviewers find their own standards sources and related tests. Call the `subagent`/`Agent`/`task` tool once per axis, all together, in the foreground:

| Axis | `agent` | Runs |
| --- | --- | --- |
| Standards | `code-reviewer-standards` | always |
| Spec | `code-reviewer-spec` | only when a spec was found |
| Distillation | `code-reviewer-tests` | always |

Each `task` carries only what this skill resolved, in this shape:

```text
Fixed point: <ref>
Commits:
<git log <fixed-point>..HEAD --oneline>
Spec: <absolute path(s) of the ticket and spec, or "no spec available">
```

Omit the `Spec:` line for `code-reviewer-standards`. If a reviewer reports `missing input`, fix the task and rerun that reviewer alone.

### 4. Aggregate

Present the reports under `## Standards`, `## Spec`, and `## Distillation` headings, verbatim or lightly cleaned; use "no spec available" under `## Spec` when that reviewer was skipped. Do **not** merge or rerank findings, because the three axes are deliberately separate (see _Why three axes_).

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Report missing consequential behavioural coverage separately from distillation opportunities. Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

The review is reported, not saved. When the user asks to keep it, write a note beneath the dev-log root tagged `review`, with the project's common `tags` and `frontmatter` defaults, and `for:` linking the ticket or spec reviewed.

## Why three axes

A change can pass one axis and fail another:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the ticket asked but breaks the project's conventions → **Spec pass, Standards fail.**
- Code that follows standards and meets the spec but adds redundant, brittle tests → **Standards and Spec pass, Distillation flags maintenance burden.**

Reporting them separately stops one axis from masking another.
