# Engineering Skills

Agent skills for software projects that keep durable knowledge out of the repo. Glossary terms, ADRs, research, prototype findings, maps, specs, tickets and bug investigations live as notes in an external **dev-log**: a folder in an Obsidian vault, linked with wikilinks and classified by frontmatter tags. The repo holds only code and two small gitignored files pointing at the dev-log.

## The skills

| Skill | Invocation | What it does |
| --- | --- | --- |
| `setup-dev-log` | `/skill:setup-dev-log` | Configures a project's dev-log: writes `dev-log.yaml` and `DEV-LOG.md`, adds a read line to `AGENTS.md`, and optionally creates an Obsidian dashboard. Previews every write for approval. |
| `domain-modeling` | model-invoked | Sharpens project terms and records hard decisions: glossary notes and ADRs. |
| `research` | model-invoked | Researches a question against primary sources and saves a cited note. |
| `prototype` | model-invoked | Builds a throwaway logic or UI prototype and records its findings. |
| `wayfinder` | `/skill:wayfinder` | Charts a large effort as a map of decision tickets and resolves them one per session. |
| `to-spec` | `/skill:to-spec` | Turns a conversation or map into a spec note. |
| `to-tickets` | `/skill:to-tickets` | Breaks a spec into tracer-bullet implementation tickets with blockers. |
| `implement` | `/skill:implement` | Implements a ticket test-first, reviews it, and closes it. |
| `implement-spec` | `/skill:implement-spec` | Implements a whole spec on an integration branch, after the user approves an orchestration plan. |
| `tdd` | model-invoked | Red-green test-driven development. |
| `diagnosing-bugs` | model-invoked | Reproduces, fixes and records a bug, and updates the external issue. |
| `code-review` | model-invoked | Reviews a diff for standards, spec compliance, and test distillation. |
| `guide` | model-invoked | Walks a developer through implementing a ticket themselves. |

All skills read the shared rules in [`skills/setup-dev-log/dev-log-contract.md`](skills/setup-dev-log/dev-log-contract.md): configuration, note identity and links, the tracker, and reference maintenance.

## Install

```bash
pi install git:github.com/juniorsundar/engineering-skills
```

Or from a local clone:

```bash
pi install ./engineering-skills
```

Other Agent Skills harnesses can use the folders in `skills/` directly: copy or symlink each one into that harness's skills directory.

## Set up a project

In the project, run `/skill:setup-dev-log` and give it a folder in your Obsidian vault. Setup writes:

```text
project/
├── dev-log.yaml   # root folder, common tags, frontmatter defaults (gitignored)
├── DEV-LOG.md     # points agents at dev-log.yaml and the contract (gitignored)
└── AGENTS.md      # gains one line: If `DEV-LOG.md` exists, read it.
```

A minimal `dev-log.yaml`:

```yaml
root: "~/Obsidian/Vault/dev_logs/my-project"
tags:
  - "project/my-project"
frontmatter:
  created:
    - "[[{{date}}]]"
    - "{{time}}"
```

Collaborators without a dev-log see only the read line in `AGENTS.md`, pointing at a file they do not have.

## The dev-log

Notes are found by tag, not folder, so skills can lay them out freely beneath the root.

| Tag | Note |
| --- | --- |
| `glossary` | Glossary for one context |
| `adr/proposed`, `adr/accepted`, `adr/deprecated`, `adr/superseded` | Architecture decision |
| `research`, `prototype`, `bug`, `review` | Findings |
| `spec` | Spec |
| `wayfinder/map` | Map of a large effort |
| `wayfinder/<type>/open`, `wayfinder/<type>/closed` | Decision ticket |
| `ticket/open`, `ticket/closed` | Implementation ticket |

The optional dashboard, `<project> dev-log.base`, has four views: maps, open decisions, open implementation work, and notes flagged `code-review-needed`. Each Wayfinder map also embeds a base listing its own open decisions and the open tickets of its specs.

## Testing

[`TESTING.md`](TESTING.md) describes how the skills were tested and lists what is still untested. [`.scratch/dev-log-setup/`](.scratch/dev-log-setup/) holds the design decisions behind the dev-log.

## Licence

MIT. Most skills are adapted from [Matt Pocock's skills](https://github.com/mattpocock/skills); see [`LICENSE`](LICENSE).
