# Skills

One folder per skill, each with a `SKILL.md`:

```
3-intelligence/skills/
  weekly-pipeline-report/
    SKILL.md
```

`SKILL.md` starts with this header on line 1:

```
---
name: weekly-pipeline-report
description: Use when you need to prepare the weekly pipeline report.
---
```

Claude reads `description` to decide when to use the skill. Write it as "Use when …". Below the header, every task skill has these sections:

```
## Inputs
## Steps
## Checks before the result is used
## Done when
What the finished result looks like, so Claude knows when to stop.
## Stop and ask when
Missing or unclear data, an action that failed twice, anything that needs an approver.
```

Your own task skills live here and reach Claude through this folder's plugin (`.claude-plugin/`). The shared skills (use-the-foundation, foundation-tour, find-next-task, expand-the-foundation, connect-a-system) come from the **foundation** plugin in the kit repo and update on their own. Install both plugins once on your Claude account; then the skills work in Chat, Cowork and Claude Code.

## Evals: does the skill still work after a change?

Each task skill can keep test cases in `evals/<case>/`:
- `input.md`: a real input, saved from a real run, with private details changed.
- `expected.md`: a checklist written by the task's owner, never by Claude:

```
written by: Dana Reyes
## Must include
- Fabrikam
## Must not include
- Tailspin
## Must flag
- to confirm
## A person checks
- The tone fits the customer
```

Run `node .claude/hooks/check.mjs --evals` after you change a skill or a term. Each case costs one model call, and nothing is changed or sent. "A person checks" items are listed for a human to judge.
