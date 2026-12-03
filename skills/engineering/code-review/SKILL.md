---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along three axes: Standards (repo conventions), Spec (requirements), and Distillation (simplest maintainable tests preserving meaningful behaviour). Runs reviews in parallel sub-agents and reports them separately. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."
---

Three-axis review of the diff between `HEAD` and a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating ticket or spec?
- **Distillation**: do the test changes preserve meaningful behavioural guarantees with the simplest maintainable suite?

All three axes run as **parallel sub-agents** so they don't pollute each other's context, then this skill aggregates their findings. Start every sub-agent with a fresh context window.

Specs and tickets live in the project's dev-log. Read `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`) to find them.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

Capture the diff command once: `git diff <fixed-point>...HEAD` (three-dot, so the comparison is against the merge-base). Also note the list of commits via `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, not inside the parallel sub-agents.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. A ticket, spec or path the user names.
2. A dev-log ticket or spec named in the branch or commit messages. For a ticket, also read the spec its `spec` property links to.
3. A note tagged `spec` in the dev-log that matches the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the standards sources

Search the repo for every file that documents how code should be written, including testing standards. When `CODING_STANDARDS.md` or `CONTRIBUTING.md` exists, it must be on the list. Identify the testing rules and their source paths for the Distillation prompt; explicitly note when none are documented.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

### 4. Prepare the Distillation context

Identify the added or modified tests and the relevant existing tests, including tests outside the diff that may protect the same behaviour. Include their paths or contents in the Distillation prompt; let the sub-agent follow related fixtures and tests as needed. If no tests changed, the Distillation sub-agent reports "no test changes"; it still flags any missing consequential behavioural coverage discovered during review separately.

The **test smell baseline** is a set of judgement calls, not automatic violations. Repository-specific testing standards override it:

- **Redundant examples**: tests exercise the same contract and failure modes without adding meaningful regression protection. → consolidate or remove only with evidence of equivalent protection.
- **Incidental assertions**: assertions pin details unrelated to the behavioural contract. → retain assertions on observable behaviour and consequential invariants.
- **Implementation coupling**: tests depend on private structure, call order, or mocks instead of observable outcomes. → rewrite around behaviour unless the interaction itself is the contract.
- **Heavy fixtures**: setup includes irrelevant state or hides the conditions that matter. → use minimal, explicit fixtures.
- **Repetitive examples**: near-identical cases obscure the contract. → use a clear table or behavioural property where existing tooling supports it, preserving consequential boundaries and failure modes.
- **Speculative test abstractions**: helpers or parameterisation obscure intent without reducing real maintenance burden. → prefer simple, explicit tests.

### 5. Spawn the sub-agents in parallel

Issue all applicable sub-agent calls together, in the foreground, and aggregate the reports they return. Every sub-agent is read-only: do not modify files.

**Standards sub-agent prompt** should include:

- The full diff command and commit list.
- The list of standards-source files you found in step 3, **plus the smell baseline from step 3** pasted in full (the sub-agent has no other access to it).
- The brief: "Report, per file/hunk where relevant, (a) every place the diff violates a documented standard: cite the standard (file + the rule); and (b) any baseline smell you spot: name it and quote the hunk. Distinguish hard violations from judgement calls: documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Skip anything tooling enforces. Under 400 words."

**Spec sub-agent prompt** should include:

- The diff command and commit list.
- The path or fetched contents of the spec.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Under 400 words."

If the spec is missing, skip the Spec sub-agent and note this in the final report.

**Distillation sub-agent prompt** should include:

- The diff command and commit list.
- The path or contents of the originating spec, if available; otherwise state "no spec available". Distillation still runs without a spec.
- The repository's testing standards and source paths from step 3.
- The test smell baseline from step 4 pasted in full.
- The relevant added, modified, and existing tests identified in step 4, including those outside the diff.
- The following brief, process, rules, and report format pasted in full:

> Review the test changes for unnecessary complexity, redundancy, and maintenance burden. Preserve meaningful behavioural guarantees using the simplest maintainable test suite; neither coverage nor test count is the objective. Start with a fresh context window. Do not modify files.
>
> **Process**
> 1. Identify the behavioural contracts exercised by the added or modified tests.
> 2. Map each test to the contracts, boundary conditions, invariants, and failure modes it protects.
> 3. Compare the new tests against each other and the relevant existing suite, following tests outside the diff as necessary.
> 4. Identify tests providing little or no additional regression protection.
> 5. Look for opportunities to consolidate examples, simplify fixtures, remove incidental assertions, or replace repetitive examples with behavioural properties.
> 6. Where existing tooling supports it, use targeted mutation testing to strengthen redundancy findings. Run only in an isolated temporary copy so the reviewed repository stays unchanged; if unavailable, report the limitation rather than installing tooling.
> 7. Report actionable distillation opportunities.
>
> **Rules**
> - Preserve independently meaningful behavioural contracts, consequential boundary conditions, and failure modes.
> - Preserve regression tests for known defects unless equivalent protection is demonstrated.
> - Passing tests or unchanged line coverage alone do not establish redundancy.
> - Prefer observable behaviour over implementation details and simple, explicit tests over speculative test abstractions.
> - Do not consolidate tests merely to reduce their number or recommend deletion without sufficient evidence of redundancy.
> - Repository-specific testing standards override the smell baseline. Smells are judgement calls, not automatic violations.
>
> **Report — under 400 words total**
> For each finding, provide the file and test name; smell or distillation opportunity; current behavioural guarantee; proposed action (**remove**, **consolidate**, **rewrite**, or **retain**); evidence that the action preserves meaningful regression protection; and confidence (**high**, **medium**, or **low**). Flag missing consequential behavioural coverage separately. If there are no actionable opportunities, say so; note any limits on the evidence.

### 6. Aggregate

Present the reports under `## Standards`, `## Spec`, and `## Distillation` headings, verbatim or lightly cleaned; use "no spec available" under `## Spec` when that sub-agent was skipped. Do **not** merge or rerank findings, because the three axes are deliberately separate (see _Why three axes_).

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Report missing consequential behavioural coverage separately from distillation opportunities. Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

The review is reported, not saved. When the user asks to keep it, write a note beneath the dev-log root tagged `review`, with the project's common `tags` and `frontmatter` defaults, and `for:` linking the ticket or spec reviewed.

## Why three axes

A change can pass one axis and fail another:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the ticket asked but breaks the project's conventions → **Spec pass, Standards fail.**

- Code that follows standards and meets the spec but adds redundant, brittle tests → **Standards and Spec pass, Distillation flags maintenance burden.**

Reporting them separately stops one axis from masking another.
