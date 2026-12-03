---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described in the spec or tickets the user gives.

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). Specs and tickets are dev-log notes. When the user names a ticket, read it and its spec, state its title, and start; if the name matches more than one note, ask.

Call the Skill tool with "tdd" where possible, at the seams agreed in the spec.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

When the work is done:

1. Call the Skill tool with "code-review" to review it, and fix what it raises.
2. Run the contract's reference maintenance for the changed code.
3. Commit to the current branch.
4. Close each finished ticket as the contract describes: write `## Resolution` with what was built and the commit, and switch the tag to `ticket/closed`.
