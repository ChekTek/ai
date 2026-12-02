---
name: herdr-fork
description: "Fork this Claude Code conversation into a new Herdr tab, in the Herdr terminal UI or the desktop app."
argument-hint: "[optional prompt for the fork]"
disable-model-invocation: true
metadata:
  targets: "claude"
---

# Herdr Fork

Herdr is a separate, unpublished terminal workspace manager; this skill only works
inside it. Follow the section for the environment, or stop if neither applies:

- `HERDR_ENV=1`: terminal UI
- `HC_TERMINAL_ID` is set: desktop app

Stop if `CLAUDE_CODE_SESSION_ID` is unset.

## Fork command

`claude --resume <session_id> --fork-session`, with `CLAUDE_CODE_SESSION_ID`
expanded before sending; the new tab's shell does not have it. If the user gave
a prompt, append it as one single-quoted argument.

Open the tab in the current directory with the title `fork`, run the fork
command once, and switch to the tab. Never resubmit the command. Reply with one
line saying the fork is open; nothing else.

## Terminal UI

1. `herdr tab create --cwd <directory> --label fork --focus`. The new pane's ID
   is `result.root_pane.pane_id` in the JSON output.
2. `herdr pane run <pane_id> <fork command>`. It may print nothing on success;
   trust its exit status.

## Desktop app

1. `hc get "$HC_TERMINAL_ID"`: the space ID is `labels["herdr.space"]`.
2. `hc run --bg --keep --no-parent --no-notify --cwd <directory> --label herdr.space=<space_id> --json`.
   `address` is the new terminal. Its tab appears a moment later.
3. `hc send <address> <fork command>`.
4. Find the tab holding that terminal in `herdr-app ls`, then
   `herdr-app do tab.rename --id <tab_id> --name fork` and
   `herdr-app do tab.select --id <tab_id>`.

Do not use `herdr-app do tab.new`.
