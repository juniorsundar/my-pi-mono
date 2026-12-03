# Glossary format

Each project has one glossary note per context, beneath the dev-log root. Most projects have a single context, so a single note named `Glossary.md`.

```md
---
tags:
  - glossary
context: "Ordering"
---

# Ordering glossary

{One or two sentences: what this context is and why it exists.}

## Language

### Order
A customer's request to buy one or more **Products**.
_Avoid_: Purchase, transaction

### Invoice
A request for payment for an **Order**, sent to its **Customer** after delivery.
_Avoid_: Bill, payment request

### Customer
A person or organization that places an **Order**.
_Avoid_: Client, buyer, account
```

## Rules

- **Be opinionated.** When several words name one concept, pick the best and list the rest under `_Avoid_`.
- **Keep definitions tight.** One or two sentences that say what the term is.
- **Bold other glossary terms inside a definition**, and let the sentence say how they relate.
- **Include only terms specific to this project.** General programming concepts such as timeouts or error types stay out, however often the project uses them.
- **Group terms under subheadings** when natural clusters emerge; a flat list is fine otherwise.
- **One heading per term**, so other notes can link to it: `[[Dev Logs/My Project/Glossary#Order|Order]]`.

## Several contexts

When the project has distinct bounded contexts, give each its own glossary note, with a `context` property naming it, for example `Glossary - Billing.md`. Record how contexts relate in a note tagged `glossary/map`:

```md
# Context map

- [[Dev Logs/My Project/Glossary - Ordering|Ordering]]: receives and tracks customer orders
- [[Dev Logs/My Project/Glossary - Billing|Billing]]: generates invoices and processes payments

## Relationships

- **Ordering → Billing**: Ordering emits `OrderPlaced`; Billing consumes it to raise an **Invoice**.
```

Decide which context a topic belongs to from the glossaries' descriptions. Ask when unclear.
