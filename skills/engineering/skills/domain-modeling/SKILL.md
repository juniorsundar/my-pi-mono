---
name: domain-modeling
description: Build and sharpen a project's domain model. Use when discussing project terminology, defining or editing glossary terms, or recording or editing an architecture decision (ADR).
---

# Domain Modeling

Sharpen the project's language and record its hard decisions while designing: challenge terms, test them against concrete scenarios, and write each settled term or decision to the dev-log as soon as it is settled.

## Before writing

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). Glossary and ADR notes live beneath the configured root and follow the contract's note, link and frontmatter rules. If the project has no `dev-log.yaml`, finish the conversation, then tell the user the settled terms and decisions could not be saved and that `/setup-dev-log` configures the dev-log.

Find existing notes by tag: glossaries are tagged `glossary`, ADRs carry one `adr/<state>` tag. Create a note only when there is a term or decision to write in it. Every new note gets the project's common `tags` and all `frontmatter` defaults from `dev-log.yaml`, with placeholders filled in.

## During the session

**Challenge against the glossary.** When the user's term conflicts with the glossary, say so immediately: "The glossary defines **Cancellation** as X, but you seem to mean Y. Which is it?"

**Sharpen fuzzy language.** When a term is vague or overloaded, propose one precise term: "By 'account', do you mean the **Customer** or the **User**? Those are different things."

**Test with scenarios.** Invent concrete edge cases that force a precise boundary between concepts.

**Check against the code.** When the user says how something works, check whether the code agrees and point out any contradiction: "The code cancels whole Orders, but you said partial cancellation is possible. Which is right?"

**Update the glossary as terms settle.** Write each term the moment it is agreed, using [GLOSSARY-FORMAT.md](GLOSSARY-FORMAT.md). The glossary holds definitions only; specs, plans and implementation choices go elsewhere.

**Trace decisions before recommending a change.** Read the relevant accepted ADRs and later linked decisions; distinguish explicit requirements, qualified decisions and your inference. Cite the specific decision a recommendation would change. If required evidence is unavailable, identify the gap instead of claiming the architecture settles it.

**Offer an ADR when a decision is hard to reverse, surprising without context, and the result of a real trade-off.** If any of the three is missing, the decision needs no ADR. Use [ADR-FORMAT.md](ADR-FORMAT.md).
