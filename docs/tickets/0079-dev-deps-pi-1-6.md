# Bring the dev dependencies up to the pi that runs

Labels: ready-for-agent

### Parent

None. Found while designing the Reading Column (ticket 0080): the repo's `@earendil-works/*` dev dependencies are 0.80.10, while the pi that loads these extensions is 1.6.0. At runtime pi maps those imports to its own copies, so the extensions already run against 1.6; only typechecking and tests use 0.80. Version 0.80 has no `HStack` and no fullscreen layout, which the Reading Column needs, and its missing APIs are the likely cause of the four long-standing `extensions/fold` typecheck errors.

### What to build

Raise the `@earendil-works/pi-ai`, `pi-coding-agent` and `pi-tui` dev dependencies, and their peer dependency ranges, from `^0.80.0` to `^1.6.0` (1.6.0 is on npm), and update the lockfile. Then make the whole repo typecheck and pass its tests against 1.6, fixing whatever the bump breaks in any extension. Code is fixed to match pi 1.6, never pinned back.

### Acceptance criteria

- [x] `package.json` dev and peer dependencies on `^1.6.0`, lockfile updated
- [x] `npm run typecheck` passes with no errors at all, the `extensions/fold` ones included
- [x] `npm test` passes
- [x] Each fix made for the bump is listed in the commit message, with the 1.6 API it moved to
