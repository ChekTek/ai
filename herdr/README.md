# Herdr launch menu

Replaces the "+" menu in the Herdr desktop app with one that opens configured
commands in new tabs. Publishing skips it when Herdr is not installed.

## Configure

Choose **Customize…** in the menu, or edit `launch-menu/launcher.json`. Changes
apply the next time the menu opens.

- `launchers` — menu entries. `command` is a list of the program and its
  arguments. `icon` is an optional path in `~/.config/herdr-app`.
- `agents` — agents to show, in order, by Herdr program key. Omit it to show
  every installed agent.
- `show` — toggles `newSpace` and `worktrees`.
- `configEditor` — command that **Customize…** opens this file with.

## How it works

`sync.mjs` publishes to `~/.config/herdr-app` (or `HERDR_APP_HOME`):

- `mods/launch-menu` — links to `launch-menu/`
- `mods/launch-tabs` — a copy of Herdr's tab bar that opens this menu
- `layouts/launch.json` — a copy of Herdr's main layout that uses that tab bar

The first publish needs Herdr open and switches to the new layout. `Cmd+Shift+L`
switches layouts.

The copies are rebuilt from Herdr's current versions on every publish. On macOS,
a launch agent also rebuilds them at login and after each Herdr update. If Herdr
changes the code being patched, the existing copies stay and a notification
appears; details are in `~/Library/Logs/herdr-sync.log`. On other platforms,
publish again after updating Herdr.

Publish again after moving this repository or changing Node.js versions, because
the launch agent stores both paths.

## Remove

```bash
node herdr/sync.mjs remove
```
