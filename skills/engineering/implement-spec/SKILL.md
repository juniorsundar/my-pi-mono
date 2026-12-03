---
name: implement-spec
description: "Implement the result of /to-spec and /to-tickets in code."
disable-model-invocation: true
---

You have a spec, and implementation tickets whose `spec` property links to it. Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`); specs and tickets are dev-log notes.

The goal is the whole spec implemented on one **integration branch**, with every ticket closed as the contract describes.

The tickets form a **task graph** through their `blocked-by` links. At any moment there is a **frontier**: the open tickets whose blockers are all closed.

Start every subagent with a fresh context window. Keep messages to and from subagents short, passing **context pointers** (paths to the spec, tickets, exploration notes and commits) instead of copying their content.

## Steps

1. Read the spec and its tickets to understand the task graph. Check the graph as the contract describes before starting.

2. Write an `## Orchestration` section into the spec note: which tickets can run in parallel and why, which must run in sequence, each worker's scope, and how the work will be integrated and validated. Ask the user to approve it, then stop until they reply. Every later step, sequential work included, waits for that approval. Ask again if the plan changes.

3. (optional) Use an **exploration subagent** for any exploration the tickets need, such as relevant code or external documentation. It saves its notes in the OS temporary directory, where later subagents can read them. Anything durable it finds goes to the dev-log through the skill that owns it, for example "research".

4. Create the integration branch. If the user asks for a PR, open a draft PR after the first merge in step 6 (a branch with no commits ahead of main cannot open one).

5. Use a fresh **implementer subagent** for each frontier ticket, each in its own worktree on its own branch, following the approved orchestration. Each implementer subagent:
   - confirms its worktree is based on the integration branch before starting, and resets onto it if not;
   - calls the Skill tool with `tdd` to build the ticket;
   - merges the integration branch tip into its own branch before reporting done;
   - reports back without editing dev-log notes.

6. When an implementer subagent finishes, merge its work into the integration branch with a **merger subagent**. Then close its ticket as the contract describes: write `## Resolution` with what was built and the merge commit, and switch the tag to `ticket/closed`.

7. When the frontier changes, start implementer subagents for the newly ready tickets, as the orchestration allows.

8. When all tickets are closed, call the Skill tool with `code-review` on the integration branch. Fix everything it raises in one fresh implementer subagent.

9. Run the contract's reference maintenance for the changed code.

10. If a draft PR exists, mark it ready for review. Report the integration branch.

11. Clean up all implementer subagent worktrees.

Only you, the lead agent, update the spec and ticket notes.
