---
name: prototype
description: Build a throwaway prototype to answer a design question. Use when the user wants to sanity-check whether a state model or logic feels right, or explore what a UI should look like.
---

# Prototype

A prototype is **throwaway code that answers a question**. The question decides the shape.

## Pick a branch

Identify which question is being answered, using the user's prompt, the surrounding code, or by asking if the user is around:

- **"Does this logic / state model feel right?"** → [LOGIC.md](LOGIC.md). Build a single shareable HTML file (free-play buttons plus tabbed guided walkthroughs) that pushes the state machine through cases that are hard to reason about on paper, and that a non-developer can drive.
- **"What should this look like?"** → [UI.md](UI.md). Generate several radically different UI variations on a single route, switchable via a URL search param and a floating bottom bar.

The two branches produce very different artifacts, so getting this wrong wastes the whole prototype. If the question is genuinely ambiguous and the user isn't reachable, default to whichever branch better matches the surrounding code (a backend module → logic; a page or component → UI) and state the assumption at the top of the prototype.

## Rules that apply to both

1. **Throwaway from day one, and clearly marked as such.** Locate the prototype code close to where it will actually be used (next to the module or page it's prototyping for) so context is obvious, but name it so a casual reader can see it's a prototype, not production. For throwaway UI routes, obey whatever routing convention the project already uses; don't invent a new top-level structure.
2. **Trivial to run.** A UI prototype starts from one command in the project's task runner: `pnpm <name>`, `python <path>`, `bun <path>`, etc. A logic demo is a single HTML file the user double-clicks. Either way, no thinking required to start it.
3. **No persistence by default.** State lives in memory. Persistence is the thing the prototype is _checking_, not something it should depend on. If the question explicitly involves a database, hit a scratch DB or a local file with a clear "PROTOTYPE, wipe me" name.
4. **Skip the polish.** No tests, no error handling beyond what makes the prototype _runnable_, no abstractions. The point is to learn something fast.
5. **Surface the state.** After every action (logic) or on every variant switch (UI), print or render the full relevant state so the user can see what changed.
6. **Record the findings when done.** Fold any validated decision into the real code, then write the findings note described below. The prototype source is temporary; the note is what lasts.

## Findings note

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). Write one note beneath the dev-log root with a descriptive filename, the project's common `tags` plus `prototype`, and all `frontmatter` defaults with placeholders filled in. When the prototype served a ticket or decision, add `for:` with a link to that note and link the findings note from it.

```md
---
tags:
  - prototype
for: "[[Dev Logs/My Project/Settings layout|Settings layout]]"
---

# Settings page layout prototype

**Question:** Which layout makes notification settings easiest to find?

## Tried

- A: single long form. B: sidebar sections. C: search-first.

## Observed

- Notification settings were found fastest in B; C felt empty with few settings.

## Verdict

Use B. Limits: tested with the current eight settings only.
```

If the user wants the runnable prototype kept, commit it to a throwaway branch and link the branch from the note. Otherwise leave the prototype files in place and tell the user where they are; removing them is the user's decision.

If the project has no `dev-log.yaml`, give the findings in the reply, say they were not saved, and point to `/setup-dev-log`.
