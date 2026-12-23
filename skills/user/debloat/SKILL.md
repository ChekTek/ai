---
name: debloat
description: "Debloat repo context by replacing unstructured text with executable code, types, lints, and tests."
argument-hint: "[path or scope]"
disable-model-invocation: true
---

# Debloat

Audit all unstructured agent-facing text in this repo (AGENTS.md, skills, markdown, comments) and replace as much of it as possible with executable code, types, lints, and tests. Then prove empirically what text actually earns its context window.
