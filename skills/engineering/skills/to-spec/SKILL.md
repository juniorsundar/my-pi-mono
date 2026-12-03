---
name: to-spec
description: "Turn the current conversation into a spec saved to the project's dev-log: synthesis of what has already been discussed."
disable-model-invocation: true
---

Turn the current conversation and your understanding of the codebase into a spec. Build it from what is already known; the one question for the user is the testing seams in step 2.

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). If the project has no `dev-log.yaml`, give the spec in the reply, say it was not saved, and point to `/setup-dev-log`.

## Process

1. Explore the code if you have not already. Use the vocabulary of the glossary notes (tagged `glossary`) throughout, and respect accepted ADRs (tagged `adr/accepted`) in the area you are touching.

2. Sketch the seams at which the feature will be tested. Prefer existing seams, and the highest seam possible. Propose any new seam as high as you can; the fewer seams, the better, ideally one. Check with the user that the seams match their expectations.

3. Write the spec as one note beneath the dev-log root, using the template below, with a descriptive filename, the project's common `tags` plus `spec`, and all `frontmatter` defaults with placeholders filled in. When the spec comes from a map or decision, add `for:` with a link to that note, and link the spec from it. Give the user the note's path.

<spec-template>

# <Feature> spec

## Problem Statement

The problem the user faces, from the user's perspective.

## Solution

The solution, from the user's perspective.

## User Stories

A long, numbered list, extensive enough to cover every aspect of the feature, each in the form:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see the balance on my accounts, so that I can make better-informed decisions about my spending
</user-story-example>

## Implementation Decisions

The decisions made, such as:

- the modules to build or modify, and their interfaces
- technical clarifications from the developer
- architectural decisions, linking any ADRs
- schema changes and API contracts
- specific interactions

Describe modules and interfaces in prose, without file paths or code, which go stale quickly. When a prototype produced a snippet that states a decision more precisely than prose (a state machine, reducer, schema or type shape), include its decision-rich part, say it came from a prototype, and link the prototype's findings note.

## Testing Decisions

- what makes a good test here: external behaviour, not implementation details
- which modules will be tested
- similar existing tests to follow

## Out of Scope

What this spec leaves out.

## Further Notes

Anything else about the feature.

</spec-template>
