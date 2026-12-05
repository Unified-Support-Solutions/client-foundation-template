---
name: expand-the-foundation
description: Use when the user wants to add something about their business to the foundation (brand, design files, ideal customer, messaging, clients won or lost, playbooks, templates), asks what else the foundation could hold, or a task fails because context is missing.
---
<!-- Copied from plugin/skills/ by scripts/sync-skills.mjs. Change the plugin copy, never this one. -->

# Expand the foundation

The foundation grows one task at a time. Add a piece when a task needs it, not because the menu lists it.

## Step 1. Find what matters
Ask, one at a time:
1. Which task are you working on, or which task went wrong because Claude did not know something?
2. What did Claude get wrong or have to ask about?

Then show the user the part of `.claude/skills/expand-the-foundation/menu.md` (in the foundation folder; in Cowork, `menu.md` in the plugin's `expand-the-foundation` skill) that fits their answer. Ask: "Which of these would have helped?" Pick one or two pieces. Not more.

## Step 2. Decide: point or write
For each piece, decide with the user:
- **Point to it** when the facts change and a system already holds them: client lists, deals, won and lost records, current numbers, design files. Write where it lives, which connected app reads it, and what each field means. Do not copy the data into the folder. A copy is out of date the next day.
- **Write it** when it is meaning, rules or knowledge that lives in people's heads: why we win and lose, who the ideal customer is, how we sound, what we may claim.

## Step 3. Build the smallest useful version
- Use the file name and layer from `menu.md`.
- Write only what the user tells you, or what you read from a source they name. Mark anything unknown as `[TO CONFIRM]`.
- Add `owner: <name>` and `checked: <date>` lines at the top. Use today's date only if the owner confirmed the content now; otherwise write `checked: [TO CONFIRM]`.
- Add any new business words to `2-customer-value-model/ontology.md` with `status: to-confirm`.
- If the piece points to a system, add or check its row in `4-trust/system-access.md`. If the system is not connected yet, use the `connect-a-system` skill.
- Add a line to `4-trust/change-log.md`.

## Step 4. Prove it helped
Run the task again with the new piece. Record the result in `4-trust/results.md`. If it did not help, say so and ask: keep, change or drop?
