# Reading Column: a centred, width-capped pi screen

Labels: ready-for-agent

Blocked by: 0079

### Parent

None. Designed in a grilling session; vocabulary in CONTEXT.md (Zen: **Reading Column**). On a wide terminal pi stretches every line from edge to edge, which means too much eye travel; pi has no width setting.

### What to build

A new `zen` extension that, in pi's fullscreen mode, lays pi's whole screen out in a Reading Column: transcript, editor, status, widgets and footer, centred and no wider than a configured maximum.

**How.** pi's fullscreen renderer lays its screen out from one layout root. The extension wraps that root in a horizontal layout: an empty spacer, pi's root, another empty spacer. (Built: the column gives pi-tui's layout engine exact widths each frame rather than two growing spacers, because pi-tui splits spare width unevenly between equal growers.) The layout engine then places it, so clicks, text selection and wheel scrolling keep landing where they should, and dialogs stay centred on the screen as they already are. pi-tui's `setLayoutRoot` is public, but pi's current root is only reachable through a field marked private: note that with a `shortcut:` comment.

**Width.** The column is the smaller of the terminal width and `zen.maxWidth` from `settings.json` (`{ "zen": { "maxWidth": 100 } }`), the project's `.pi/settings.json` winning over `~/.pi/agent/settings.json`, read on `session_start` the way `subagents.enabled` is. Anything other than a positive whole number means 100. Below the maximum the column is the full width with no margin; above it the spare width is split evenly, an odd column going to the right.

**When.** Applied on `session_start` (startup, `/reload`, new session, resume). `/zen` toggles it for the session, and also puts it back after a mid-session switch between pi's renderers, which drops it. Applying never wraps the wrapper twice.

**Failing.** In `regular` mode nothing happens. If pi's layout root cannot be found, for example because an update renamed the private field, nothing happens and nothing is said: pi is left untouched, never half-wrapped.

### Acceptance criteria

- [x] Tests through the extension's entry point, with a fake pi and a fake fullscreen `TUI` holding a real pi-tui component:
  - [x] the root is wrapped; rendered at 200 columns every line is 50 blank columns, the content at 100 columns, 50 blank columns
  - [x] rendered at 80 columns the content is full width; an odd spare column goes to the right
  - [x] `/zen` restores pi's root and a second `/zen` wraps it again; applying twice never double-wraps
  - [x] a `regular`-mode `TUI`, or one with no readable root, is left alone and nothing is notified
  - [x] `zen.maxWidth` is read project-first; invalid values fall back to 100
- [x] One test against pi-tui's real fullscreen class that the private root field the extension reads still exists under that name
- [ ] Checked once by hand in your terminal: the column is centred; mouse selection, clicks and wheel scrolling work inside it; dialogs still show
- [x] `npm test` and `npm run typecheck` pass
