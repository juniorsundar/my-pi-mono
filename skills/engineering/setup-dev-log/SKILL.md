---
name: setup-dev-log
description: "Configure this project's external Obsidian dev-log."
disable-model-invocation: true
---

# Setup Dev-log

Read [dev-log-contract.md](dev-log-contract.md) first. It defines the configuration schema, root validation and note rules used below.

## 1. Inspect

Read the project's `dev-log.yaml`, `DEV-LOG.md`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, and the files they point to. List every instruction that stores durable development knowledge inside the project.

Find the absolute path of this skill's `dev-log-contract.md` and confirm it is readable. If it is missing, stop and report broken setup.

Keep valid existing values. Ask the user for anything missing or anything they want to change:

- `root`: an external, project-specific directory
- common `tags` (may be empty)
- `frontmatter` defaults (optional)

Validate the root as the contract describes: resolve symlinks, resolve missing components through existing ancestors, confirm it lies outside the project, find exactly one vault boundary, and check access. When changing an existing root, list notes and Bases already under the new root and ask how to handle them. If validation fails, stop and explain. For invalid YAML, show the correction.

Inspection is read-only. Done when every value is known and valid and every conflict is listed.

## 2. Preview

Show:

- resolved project, root and vault paths
- directories to create
- the proposed `dev-log.yaml`
- the proposed `DEV-LOG.md`
- the read line for the project instruction file
- for a Git project, the `.gitignore` entries
- repairs to conflicting instructions in `AGENTS.md` or `CLAUDE.md`
- for a root change: old and new paths, and that existing notes stay at the old root
- dashboard: if the user wants one and the root has no `.base` file yet, the proposed path `<root>/<project directory name> dev-log.base` (editable); otherwise the existing Bases, kept as they are

`DEV-LOG.md` belongs to setup. Write it with this content, using the contract's actual absolute path:

```markdown
## Dev-log

Before reading or writing persistent development knowledge, read
`dev-log.yaml` and `<absolute path>/dev-log-contract.md`.
Before completing code changes, follow that contract's reference-maintenance procedure.
```

The project instruction file is `AGENTS.md` if it exists, otherwise `CLAUDE.md`; if neither exists, create `AGENTS.md`. Append this as its last line, unless it is already present:

```markdown
If `DEV-LOG.md` exists, read it.
```

`DEV-LOG.md` and `dev-log.yaml` contain paths on this machine. In a Git project, add both to `.gitignore` unless it already covers them.

If `AGENTS.md` or `CLAUDE.md` already contains a `## Dev-log` section, remove it; `DEV-LOG.md` replaces it. Other repairs change only the conflicting instructions; the files they point to stay as they are.

If nothing needs to change, report that setup is already complete. Otherwise ask the user to approve this preview. Only approval of this preview counts. Done when the user approves.

## 3. Apply

Just before writing, re-read the affected files and revalidate the root. If anything differs from the preview, show an updated preview and ask again.

Then make exactly these changes, in order:

1. Create the approved missing root directories.
2. Write `dev-log.yaml`, keeping existing comments.
3. Write `DEV-LOG.md`.
4. Append the read line, add the `.gitignore` entries, and make the approved repairs. Keep the rest of `AGENTS.md`, `CLAUDE.md` and `.gitignore` unchanged.
5. If a dashboard was approved, write it from [dashboard-template.base](dashboard-template.base), replacing `{{root}}` with the root's path relative to the vault. If this step fails, report it separately; the configuration above still stands.

If a step fails, stop and report what was written and what was not. Leave written files in place; rerunning setup previews the repair.

## 4. Verify and report

Re-read the written files. Revalidate the root, vault and contract path. Confirm `DEV-LOG.md` matches the content above, the project instruction file contains the read line once, and, in a Git project, `git check-ignore` reports both local files as ignored.

Report:

- **Configuration:** complete, already complete, or incomplete with what remains (for example, a declined conflict repair)
- **Dashboard:** created (path), kept (existing Bases), or declined
