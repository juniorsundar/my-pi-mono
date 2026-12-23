# Distill formats

## Ledger

`pages/dev_logs/Distillation ledger.md` uses plain lists. Wikilinks carry full paths so they resolve from any note.

```md
---
created:
  - "[[YYYY-MM-DD]]"
  - "HH:MM"
dg-publish: false
tags: null
---

# Distillation ledger

## Done

- **Pure ALOHA**, YYYY-MM-DD
  - Pages [[pages/Pure ALOHA|Pure ALOHA]], [[pages/Time Division Multiple Access (TDMA)|TDMA]] (merged)
  - Trimmed [[pages/dev_logs/rtls/Air-interface and anchor-uplink limits|Air-interface and anchor-uplink limits]], …

## Candidates

- **VT escape sequences**
  - Projects dispersion, rt1180-tamper-detection
  - Example [[pages/dev_logs/…|…]]
  - Deferred from PTY because its trims did not need it

## Rejected

- **p99 latency**, mentioned only in passing
```

## Scout brief

Fill in and send to each scout.

> Read every note under `<vault>/pages/dev_logs/<project>/`, including ADRs. List up to 15 concepts that the notes explain generically and that transfer to other projects, such as protocols, standards, formulas, algorithms and techniques. Skip project decisions, measurements, code facts and these topics `<Done and Rejected topics from the Ledger>`.
>
> Order concepts by explanation volume. For each, return
> - name and abbreviation
> - paths of logs that explain it, and the count of logs that only mention it
> - approximate lines of generic explanation available to trim
> - adjacent concepts it relies on
>
> Return the list alone, without quoted passages.

## Page review

One block per page, ordered as new main page, new siblings, then merges.

```md
### NEW `pages/Pure ALOHA.md`
<full draft>

Unverified claims
- <claim>

### MERGE ⚠ published `pages/WebSockets.md`
Reason (a), the trim in <log> needs the close-handshake detail.

Added under `# Key Functions`
<added text>

Contradiction
- <log states X, page states Y>
```

## Log trim review

One block per log, showing changed passages only.

```md
### `pages/dev_logs/rtls/Air-interface and anchor-uplink limits.md`
Before
> <original passage>

After
> <replacement>
```

Close the review with "Approve all, or name logs to exclude."
