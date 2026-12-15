---
name: subagents
description: "Use to run tasks in parallel, to get a design, an implementation, or a code review from another model, or when the user asks for subagents."
compatibility: "Requires the pi CLI with a GitHub Copilot login."
---

# Subagents

Start Pi agents, wait for their reports, then verify their work. You own the
result. A subagent must not start subagents.

## Model

Always use `--provider github-copilot`. Find the newest ID with
`pi --list-models <name>`.

| Work                            | Model                |
| ------------------------------- | -------------------- |
| Planning, design, creative work | newest `claude-opus` |
| A documented plan, grunt work   | newest `sol`         |
| Code review                     | newest `astra`       |

Use `--thinking high`. Use `medium` or `low` only for a simple task.

## Brief

A subagent knows only its brief. Give it:

- the goal, and the conditions that show the work is complete
- the files to read
- the limits: no commit, push, or pull request unless the user asked
- the report to return: changes, checks that it ran, problems that remain

Write a long brief to a file and give the path.

## Run

```bash
pi -p --no-session -a \
  --provider github-copilot --model <id> --thinking high \
  "<brief>" < /dev/null
```

- Keep `< /dev/null`. Without it, `pi -p` waits for input.
- The report is on stdout. The command exits when the subagent stops.
- Run a long task in the background and wait for the exit. Do not poll.
- No output, or an exit code that is not zero, is a failure. Run it again with
  `--mode json` and read `errorMessage`.
- For follow-ups, replace `--no-session` with `--session-id <uuid>` on each
  call.
- A reviewer must not edit. Add `--tools read,grep,find,ls`.

## Parallel

- Give each subagent that edits its own worktree:
  `git worktree add --detach <dir> HEAD`.
- Install dependencies in each worktree. Do not link `node_modules` from
  another checkout.
- Give each subagent its own port.

## Verify

A report is a claim. Verify it.

1. Read the diff.
2. Run the build and the tests yourself.
3. Run `git status --short` in the main checkout. A subagent can change files
   outside its worktree.
4. Send a maximum of three follow-ups. Then complete the work yourself.

Report what changed, what you verified, and what remains.
