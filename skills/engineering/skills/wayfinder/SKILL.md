---
name: wayfinder
description: Plan a large piece of work (more than one agent session can hold) as a map of decision tickets in the dev-log, and resolve them one at a time until the way to the destination is clear.
disable-model-invocation: true
---

A loose idea is too big for one session, and the way from here to its **destination** is not yet visible. Wayfinder charts that way as a **map** in the dev-log, then works its **decision tickets** one at a time until the route is clear.

Read the project's `dev-log.yaml` and the dev-log contract it points to (named in `DEV-LOG.md`). The contract's Tracker section defines the map and ticket notes, their tags and links, and how to choose, close and repair tickets. Every new note gets the project's common `tags` and all `frontmatter` defaults with placeholders filled in. If the project has no `dev-log.yaml`, stop and point the user to `/setup-dev-log`.

## Plan, don't do

Wayfinder produces decisions. The map is done when nothing is left to decide before someone does the work. The urge to start doing the work usually means you have reached the edge of the map and it is time to hand off. A map's **Notes** can say otherwise and carry execution into the map.

## Refer by name

Refer to maps and tickets by their title, written as a link. Inside notes, use a wikilink: `[[Dev Logs/My Project/Choose storage|Choose storage]]`. In replies to the user, use the contract's Markdown link form: `[Choose storage](</home/you/Vault/Dev Logs/My Project/Choose storage.md>)`. Titles read at a glance; a list of filenames or orders does not.

## The map

A map is a note tagged `wayfinder/map`. It is an **index**: each decision lives in its ticket, and the map gives a one-line gist and a link. Open tickets are found by searching for notes whose `map` links to this one; the map's Tickets section embeds a base that shows them in Obsidian.

```markdown
## Destination

<What reaching the end of this map looks like: the spec, decision or change this effort is heading for. One or two lines.>

## Tickets

<The contents of map-tickets.base, inside a ```base code block.>

## Notes

<Domain, skills every session should use, standing preferences for this effort.>

## Decisions so far

- [[<ticket path>|<ticket title>]]: <one-line gist of the answer>

## Not yet specified

<In-scope questions that cannot yet be stated precisely.>

## Out of scope

- [[<ticket path>|<ticket title>]]: <gist, and why it is out of scope>
```

## Tickets

A ticket is a note with a `map` link to its map, an `order`, and one tag `wayfinder/<type>/open`. Its body is the question, sized for one session:

```markdown
---
tags:
  - wayfinder/grilling/open
map: "[[Dev Logs/My Project/Gift cards|Gift cards]]"
order: 3
blocked-by:
  - "[[Dev Logs/My Project/Choose storage|Choose storage]]"
---

# Gift card expiry

## Question

<The decision or investigation this ticket resolves.>
```

Notes created while resolving a ticket (research, prototype findings, ADRs) link to the ticket with `for:`, and the ticket links back to them.

## Ticket types

A **HITL** ticket is resolved in a live exchange with the user, who gives every answer. The agent asks and recommends and waits for the user's reply before recording anything. An **AFK** ticket is resolved by the agent alone.

- **Research** (AFK): finding a fact a decision waits on, from documentation, third-party APIs or local knowledge. Resolve it by calling the Skill tool with "research", giving it the ticket.
- **Prototype** (HITL): making a cheap, rough artifact to react to, when the question is how something should look or behave. Resolve it by calling the Skill tool with "prototype", giving it the ticket.
- **Grilling** (HITL): conversation, the default type. Resolve it by calling the Skill tool twice, for "grilling" and "domain-modeling".
- **Task** (HITL or AFK): work that must be done before a decision can be made, such as signing up for a service or provisioning access. Do it yourself where you can; otherwise give the user a precise checklist. The resolution records what was done and any facts later tickets need.

## Fog of war

Chart only what you can see. The **Not yet specified** section holds the questions you can tell are coming but cannot yet state precisely. Resolving a ticket clears the fog ahead of it, and newly sharp questions become tickets.

Make a ticket when the question can be stated precisely now, even if it is blocked. Keep a question in Not yet specified while it is still vague, as one coarse patch; it may later become several tickets, or none.

Not yet specified holds only open, in-scope questions that are not yet tickets. Decided questions belong in Decisions so far, ticketed ones in their tickets, and ruled-out ones in Out of scope.

## Out of scope

The destination fixes the scope. Work beyond it goes in **Out of scope**, the work consciously ruled out of this effort. It returns only if the destination is redrawn, as a new effort.

When an existing ticket turns out to lie beyond the destination, close it with a resolution saying why, and add it to Out of scope instead of Decisions so far.

## Chart a map

The user brings a loose idea.

1. **Name the destination.** Call the Skill tool twice, for "grilling" and "domain-modeling", to settle what the map is heading for.
2. **Map the frontier.** Grill again, breadth-first, across the whole space, surfacing open decisions and first steps. Put each question the user did not raise to them; it becomes a ticket only once they agree. If no fog remains and the work fits one session, the user needs no map: stop and ask how they want to proceed.
3. **Create the map** with Destination and Notes filled in, the Tickets section holding [map-tickets.base](map-tickets.base) in a ```base code block, Decisions so far empty, and the fog in Not yet specified.
4. **Create the tickets** you can state now, each with `map` and `order`. Then, in a second pass, add `blocked-by` links between them.
5. **Resolve the research tickets** you created in parallel, each with its own subagent with a fresh context window, calling the Skill tool with "research".
6. Stop. Charting is one session's work.

## Work through the map

The user names a map, and optionally a ticket. Work in one session per map at a time, and resolve one non-research ticket per session.

1. Load the map.
2. Check the map's tickets with `python3 <wayfinder-skill-dir>/check_tracker.py <dev-log-root> <vault-root> <map-note>` (requires PyYAML; install it in a Python environment if missing). Resolve every reported error before choosing work. The checker lists open decisions in order with blockers; choose the named ticket, or the next by the contract's rule.
3. Resolve it as its tag's type says. Read related tickets and notes as needed, and call the Skill tool for any skills the map's Notes name. When the type is unclear, treat it as grilling.
4. Close it as the contract describes: write `## Resolution`, switch the tag to `closed`, and add a link and gist to the map.
5. Turn newly sharp fog into tickets and remove it from Not yet specified. If the answer puts a ticket beyond the destination, rule it out of scope. If it invalidates other tickets, update them.
