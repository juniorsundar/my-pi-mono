# ADR format

Each ADR is its own note beneath the dev-log root, named `ADR-NNNN Short title.md`. Take the next number by finding the highest `ADR-NNNN` among notes with an `adr/...` tag and adding one; start at `ADR-0001`.

```md
---
tags:
  - adr/accepted
---

# ADR-0007 Event-source the order write model

{1-3 sentences: the context, what we decided, and why.}
```

An ADR can be a single paragraph. Its value is recording that a decision was made and why.

## State

Each ADR has exactly one state tag:

| Tag | Meaning |
| --- | --- |
| `adr/proposed` | Under discussion. |
| `adr/accepted` | In force. The default when recording a decision already made. |
| `adr/deprecated` | No longer in force, with nothing replacing it. |
| `adr/superseded` | Replaced by a later ADR. |

To replace an ADR, write the new one with `supersedes: "[[link to old ADR]]"` (a list if it replaces several). On the old one, switch the tag to `adr/superseded` and add `superseded-by: "[[link to new ADR]]"`. Leave the old ADR's text as it is.

## Optional sections

Add these only when they carry real information:

- **Considered options:** rejected alternatives worth remembering.
- **Consequences:** downstream effects a reader would not expect.

## What qualifies

An ADR is worth writing when the decision is hard to reverse, surprising without context, and the result of a real trade-off. Typical cases:

- **Architectural shape.** "We're using a monorepo." "The write model is event-sourced; the read model is projected into Postgres."
- **Integration between contexts.** "Ordering and Billing communicate through domain events, not synchronous HTTP."
- **Technology choices with lock-in.** Database, message bus, auth provider, deployment target: the ones that take a quarter to swap out.
- **Boundary and scope decisions.** "Customer data is owned by the Customer context; others reference it by ID." Explicit no-s count as much as yes-s.
- **Deliberate deviations from the obvious path.** "We use hand-written SQL instead of an ORM because X." These stop the next engineer from "fixing" something deliberate.
- **Constraints invisible in the code.** "We can't use AWS because of compliance requirements."
- **Rejected alternatives whose rejection is subtle.** If REST beat GraphQL for non-obvious reasons, record it before someone proposes GraphQL again.

## Conflicts

When new work contradicts an accepted ADR, name it: "Contradicts ADR-0007 (event-sourced orders), but worth reopening because…"
