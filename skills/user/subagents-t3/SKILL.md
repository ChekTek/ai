---
name: subagents-t3
description: "Run tasks in parallel, or get a design, an implementation, or a code review from another model, with T3 Code subagents."
argument-hint: "[task, and optional model or effort]"
compatibility: "Requires T3 Code with the GitHub Copilot provider enabled."
disable-model-invocation: true
---

# Subagents in T3 Code

Start subagents with T3 Code, wait for their reports, then verify their work.
You own the result. A subagent must not start subagents.

## Model

Always use the `githubCopilot` provider, also for models that another provider
offers.

| Work                            | Model                |
| ------------------------------- | -------------------- |
| Planning, design, creative work | newest `claude-opus` |
| A documented plan, grunt work   | newest `sol`         |
| Code review                     | newest `astra`       |

- If the user names a model or an effort, use it. Any Copilot model is
  permitted, for example `neon` or `grok`.
- Find the ID with `orchestrator_capabilities` and `search: "<name>"`. The list
  without `search` is not complete.
- Use `reasoningEffort: "high"`. Use `medium` or `low` only for a simple task.
- If the model is not available, tell the user. Do not replace it.

## Brief

A subagent knows only its brief. Give it:

- the goal, and the conditions that show the work is complete
- the files to read
- the limits: no subagents, and no commit, push, or pull request unless the
  user asked
- the report to return: changes, checks that it ran, problems that remain

Write a long brief to a file and give the absolute path.

## Run

Call `delegate_task`:

```json
{
  "title": "<short title>",
  "role": "review",
  "task": "<brief>",
  "target": {
    "providerInstanceId": "githubCopilot",
    "model": "<id>",
    "options": { "reasoningEffort": "high" }
  }
}
```

- Set `role` to `design`, `implementation`, `review`, `research`, `test`, or
  `general`.
- T3 Code wakes you when the subagent stops. Do not poll.
- For follow-ups, use `t3_thread_send` with the subagent's thread ID.
- Stop a subagent that you do not need with `task_cancel`.
- A reviewer must not edit. Put this in the brief. T3 Code does not enforce it.

## Parallel

- Give each subagent that edits its own worktree: `isolation: "worktree"`.
- A worktree starts from your current commit. If the task needs uncommitted
  changes, write them to a patch file and give the path in the brief.
- Install dependencies in each worktree. Do not link `node_modules` from
  another checkout.
- Give each subagent its own port.

## Verify

A report is a claim. Verify it.

1. Read the diff.
2. Run the build and the tests yourself.
3. Run `git status --short` in the main checkout. A subagent can change files
   outside its worktree, and a reviewer can edit.
4. Send a maximum of three follow-ups. Then complete the work yourself.

Report what changed, what you verified, and what remains.
