---
description: "Use when setting project-wide coding standards, collaboration rules, and git repository workflow expectations."
---

# General Instructions

## Code

- Regex only when absolutely necessary; comment what it matches and why.
- New dependencies only when necessary: well-maintained, widely used, permissive license.
- Before adding/upgrading dependencies, check sources, install scripts, and vulnerabilities (including transitives).
- Don't write unit tests unless asked.
- Do not write inline comments unless asked.
- Code is the source of truth. If doc comments are required, use the `tldr` skill, never add history, don't edit existing docs unless the code change makes them wrong.

## Git - Commits, Pull Requests (Merge Requests), Issues, Comments

- Use the `tldr` skill
- Say only what changed, not what you did not do or how you verified it.
- Never add AI attribution
- Do not include JIRA references/links
- Changesets: write as release notes

## Virtual Machines

- A VM is a sandbox. Keep it isolated from the host.
- To give files to a VM, use the `vm-file-share` skill.
