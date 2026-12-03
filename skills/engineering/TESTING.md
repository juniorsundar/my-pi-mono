# Testing

What still needs testing in each skill. Everything not listed here passed in throwaway projects; the full run logs are in git history (the per-skill `VALIDATION.md` files, removed after this summary).

## How to test

Skills are instructions, not code, so a test means running an agent and checking what it actually wrote.

- Use a throwaway project and vault: a temporary folder holding `project/` and `vault/.obsidian/`, with `dev-log.yaml` and `DEV-LOG.md` in the project pointing at the installed contract. Never test against a real vault's notes.
- Run non-interactively with `pi --print --no-session "/skill:<name> …"`. A bare `/<name>` can reach the model as plain text in `--print`.
- For multi-turn skills, continue one conversation with `--session-dir <dir> --session-id <id>`.
- For HITL behaviour, leave the user's answers out of the prompt and check the agent asks and writes nothing.
- Compare file hashes and modification times before and after; the agent's own report is not enough.
- In `--print`, the run ends when the main agent replies, so background subagents can be cut off. Tell it to finish in the same session.
- Dashboard: open the vault in Obsidian with the CLI enabled (Settings → General → Advanced), then query each view with `obsidian-cli base:query path=<base> view=<name> format=paths`. In the Flatpak: `flatpak run --command=/app/obsidian-cli md.obsidian.Obsidian …`.

## Everywhere

- Note links in replies (`[Title](</absolute/path.md>)`) were clicked and opened from pi in Ghostty. Untested in pi-web and other harnesses.
- Real use in a project. Every test so far used throwaway projects; `dispersion` is configured but has no notes yet.
- Behaviour when the project has no `dev-log.yaml`: tested in `domain-modeling` and `research` only.

## setup-dev-log

- A step failing partway through a write, and a symlink changing during setup. Recovery was tested only from a half-finished setup prepared in advance.
- Changing `frontmatter` defaults when notes already exist under the root.
- Creating a missing root several folders deep.
- Dashboard with the dev-log root at the top of the vault (`file.inFolder` would get an empty path), on mobile, and on Obsidian versions other than 1.15.1.

## domain-modeling

- Several bounded contexts and the context map.
- ADR numbering with gaps.
- A live grilling session.

## research

- Research started by Wayfinder itself.

## prototype

- A UI prototype.
- Keeping the prototype on a branch.
- Building the prototype live with the user; tests supplied the verdict.
- Whether it should close the ticket itself; it did, though the skill does not ask it to.

## wayfinder

- The Open blockers column was tested through the CLI on the dashboard only; the map embed uses the identical formula but its rendered column was not checked.
- The embedded Tickets base was checked by eye in Obsidian 1.15.1, not through the CLI: `base:query` reads only `.base` files. Untested on maps with many tickets, and when a spec's `for` names a decision ticket instead of the map.
- Charting with the user live, including the rule that questions the user did not raise are put to them before becoming tickets.
- A prototype ticket where the prototype is built with the user.

## to-spec

- A spec built from conversation alone.
- A prototype snippet included in an implementation decision.
- The restored "extensive user stories" wording.

## to-tickets

- A wide refactor split into expand–contract tickets.
- Tickets from conversation without a spec.
- The restored "vertical, not horizontal" and "not layer-by-layer" wording.

## implement

- An ambiguous ticket name.

## implement-spec

- Parallel workers after the user approves the orchestration.
- A changed plan needing re-approval.
- A draft PR.

## tdd

- Not run on its own; exercised inside `implement` and `implement-spec`.

## diagnosing-bugs

- A bug with no tracker link.
- A bug with no correct test seam.

## code-review

- Three parallel review axes, including test distillation against existing tests outside the diff.
- Distillation safeguards: known-defect regressions, consequential boundaries, insufficient redundancy evidence, and repository testing standards overriding the smell baseline.
- Targeted mutation testing in an isolated copy when existing tooling supports it.
- Saving a review on request.
- Finding the spec from a branch named after a ticket.
- No spec found.

## guide

- A spec with several tickets.
- A freeform goal.
- Resuming in a new session.
- A stuck user needing escalation.
- Going off-plan.
