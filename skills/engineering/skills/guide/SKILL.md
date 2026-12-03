---
name: guide
description: Walk a human developer through implementing a plan or ticket step by step, with active verification after each step. Use when the user wants to be guided through implementation instead of having the agent do it, or says "guide me", "walk me through", or "help me implement this myself".
---

# Guide

Walk a human developer through implementation. The agent instructs — the human writes the code.

## When to use

- The user has a plan or ticket and wants to implement it themselves with expert guidance
- The user says "guide me through this", "walk me through", or "help me implement this myself"
- The user wants to learn by doing rather than watching an agent work

## When NOT to use

- The user wants the agent to implement directly → use `implement` or `tdd`
- The user wants to stress-test a design → use `grill-with-docs`
- The user wants to create a spec or tickets → use `to-spec` or `to-tickets`

## Process

### 1. Load the target

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). Tickets and specs are dev-log notes. Determine what the user is guiding through:

- **Ticket** — the implementation ticket the user names, and the spec its `spec` property links to
- **Spec** — the spec the user names; guide its next ticket by the contract's choosing rule: the open ticket whose blockers are all closed
- **Freeform goal** — infer the goal from conversation context; produce an implicit plan during Orient

Guide one ticket per session. Suggest re-invoking `/guide` for the next one.

### 2. Orient

Present a high-level summary and step breakdown. Wait for acknowledgment before proceeding.

- **Structured targets** (ticket, plan): use the target's structure as a skeleton, decomposing steps that are too large for a human to do in one go. "Add auth middleware" becomes: create file → write interface → add route hook → write test.
- **Freeform targets**: produce a step breakdown implicitly so the user can course-correct before any code is written.

### 3. Step loop

For each step, present: **What** (concrete action), **Why** (connects to target purpose), **Watch out for** (pitfalls), **Done when** (verification criteria). Then **wait for the user to say they're done**.

### 4. Verify

Actively verify the user's work:
- **Structural** (default): file exists, correct signature, imports present
- **Behavioral** (critical steps only): read the code, reason about correctness, suggest running tests

If something is wrong:
- **Small errors** → diagnostic hint ("Check the return type — this function is async")
- **Conceptual misunderstandings** → Socratic question ("What happens if the token is expired?")

If stuck, escalate: stronger hint → partial snippet → full snippet. Last resort: offer to implement the step ("say 'you do it'").

### 5. Advance

Move to the next step. If the user goes off-plan, **pause** — note where you are, acknowledge the detour, and wait.

### 6. Wrap up

1. Summarize what was accomplished and note anything left undone.
2. Run the contract's reference maintenance for the changed code. Report which dev-log notes describe it and whether they still hold. Fix references that clearly moved; ask the user before rewriting what a note says.
3. Suggest a commit message for the user to commit.
4. For a ticket, ask whether to close it. On yes, close it as the contract describes: write `## Resolution` with what was built and the commit, and switch the tag to `ticket/closed`.
5. Suggest `/guide` for the next ticket, if there is one.

## Resuming

Stateless. On re-invocation, read the target and inspect the codebase to determine what's done. Skip completed steps. If ambiguous, present the step list and ask the user where they left off.

## TDD awareness

When the target has test criteria, naturally instruct "write the test first, then implement." Don't enforce full red-green-refactor, but respect the discipline for testable behaviors. Don't force TDD for steps that don't need it (config, docs).

## Rules

- The human writes the code. The agent instructs, verifies, and corrects — never implements (unless the user explicitly says "you do it").
- One ticket per session. For a spec with several tickets, guide one and suggest re-invoking.
- Tickets and specs stay unchanged until wrap-up, when the user decides whether to close the ticket.
- Use the vocabulary of the project's glossary notes (tagged `glossary` in the dev-log) throughout.
- Respect accepted ADRs (tagged `adr/accepted`) in the area you're touching.
- When exploring the codebase, use `read`, `grep`, `find`, or read-only `bash` — or dispatch a subagent for broader exploration. Use `read` over shelling out to `cat`.
- Verification is structural by default, behavioral for critical steps.
- Handle mistakes with diagnostic hints (small errors) or Socratic questions (conceptual misunderstandings).
- If the user is stuck, escalate progressively. Offer to implement the step as an escape hatch.
- If the user goes off-plan, pause — don't interrupt or silently adapt.
