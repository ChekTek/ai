---
name: code-review
description: "Review code changes for bugs, scope, simplification, readability, and code reduction."
argument-hint: "[PR, branch, commit, range, or path]"
disable-model-invocation: true
---

# Code Review

Review only; don't change code or Git state unless asked.

## Target

Use the first that applies:

1. The user-specified target.
2. Uncommitted changes, including untracked files.
3. `git diff <base>...HEAD`, where base is `main`, or `develop` if there is no `main` (local or remote).

Ask if unclear. Stop if there are no changes.

## Review

Read the change's goal (ticket, PR description, commit messages), applicable repo instructions, the diff, and the code it touches.

Report only problems that the diff causes or that stop the diff from reaching its goal:

- **Bugs:** give the trigger and the impact.
- **Scope:** code in the diff that the goal does not need.
- **Simplification / reduction:** a smaller way to reach the same goal.
- **Readability:** names, flow, and intent in the diff; not style preferences.
- **Dependencies:** need, source, install scripts, vulnerabilities (including transitives), dev vs runtime, lockfile.
- **Other:** security, performance, and compatibility in the diff.

Do not propose new abstractions, events, or refactors unless the bug needs them.
Put problems that existed before the diff under "Out of scope": one line each, no fix.
Check each finding against the code. Run focused checks when practical.

## Report

Use the `tldr` skill. Worst first. For each finding: problem, trigger, smallest fix, at most 3 lines.
Return the report in one fenced `markdown` block.
