---
name: weekly-review
description: Use at the end of the week, when the user asks for a weekly review, a retro, "what did we learn", or how to improve the foundation, or when the session briefing says a review is due. Reads the week's evidence, proposes improvements for the user, for their foundation and for the kit, and applies only what the user approves.
---
<!-- Copied from plugin/skills/ by scripts/sync-skills.mjs. Change the plugin copy, never this one. -->

# Weekly review

The foundation gets better only when what the week taught is written back into it. This review does that, from evidence, with the user deciding every change.

**Rules for this review**
- Use only the evidence. Every finding cites its source: a change-log line, a results row, a decision, a check line. If there is not enough evidence (for example, one run of a task), say so and do not draw a trend.
- Propose, never change silently. Apply a proposal only after the user approves that proposal.
- Do not update a `checked:` date, confirm a term, or set any system to `Write: yes`. Those belong to the owner, and to a recorded decision.
- Do not record a value entry as "confirmed" or "settled". The receiver's words confirm it, and a person records it.
- Keep it short. Three to five proposals that matter beat a long list.

## Step 1. Gather the evidence
In Claude Code, run `node .claude/hooks/week-data.mjs` (add `--days 14` if the last review was two weeks ago). It prints the week's change log, results, decisions, terms to confirm, stale terms, inbox ideas, the last eval runs and the check's warnings. In Chat, ask the user to attach `4-trust/results.md`, `4-trust/change-log.md` and `2-customer-value-model/ontology.md`, and say that the review is less complete without the check.

Also read the previous review in `4-trust/reviews/`, if there is one, and note which of its proposals were done. Then read the dream files listed in `dream_files_this_period` (local in `.claude/state/dreams/`, or `_inbox/dreams/` if the team shares them): their proposals come from past conversations. Check each one against the evidence, and carry the sound ones into Step 3 marked "from the dream". Drop any that repeat a proposal already decided.

## Step 2. What happened
Write, short, and start with value:
- **Did it land?** For each intention, compare what was hoped with what landed, in words. Use `value_entries_this_period` and `value_entries_waiting`. Ask the question: did what landed serve the intention behind the work? Quote the receiver's words where there are some. Never give a percentage or a score: if some entries did not land, say which ones and what to look at. The Value-First Team calls this Return on Intention.
- **Waiting on someone:** entries at "witnessed" or "shown" that the receiver has not spoken to. Propose who asks them, and how.
- **Results:** for each task run this week, the before and after (time, corrections, what was missing). Is the task getting better, the same or worse? Say "too few runs to tell" when that is true.
- **What went wrong:** corrections that repeat, things that were missing, warnings from the check.
- **What changed:** files and decisions from the change log.

## Step 3. Proposals, in three groups
For each proposal: what to do, why (with its evidence), who owns it, and the effort (small, medium, large).

**For you and your team** (habits and people):
- Terms waiting on an owner, and stale terms to recheck. Name the owner.
- A task skill that is not being used, or results not being recorded.
- The next task from `3-intelligence/task-candidates.md`, if the current one has settled.
- Session habits, if the evidence shows a problem (for example, long sessions, or `/clear` not used).
- A task with results but no intention: who is it for? An intention that no entry has reached in weeks: is it still the right work?

**For your foundation** (files Claude can change once you approve):
- A step to add to a task skill, from a correction that repeats.
- A new term, a missing `lives in` line, or a definition to tighten.
- A new eval case from a mistake this week, with the owner writing its checklist.
- A rule or a check in `4-trust/` that would have prevented a problem.
- A piece from the menu (`expand-the-foundation`) that a task clearly needed.
- Something to remove: a skill, a file or a rule that costs more upkeep than it saves.

**For the kit** (feedback for the people who maintain the foundation kit):
- Anything in the kit itself that got in the way: a confusing skill, a check that warned wrongly, a missing piece of the menu, a hook that did not fire.

## Step 4. Decide and apply
Show the proposals as a numbered list. Ask the user which to apply now, which to leave, and which to drop. Then:
1. Apply each approved change, one at a time, and show it.
2. After any change to a task skill or a term, run `node .claude/hooks/check.mjs --evals` if the skill has evals, and report the result. If an eval fails, say so and offer to undo the change.
3. Record each change that alters how the team works in `4-trust/decisions.md`.

## Step 5. Write the review
Save `4-trust/reviews/<today's date>.md` with these sections: Period · Did it land · Results · What went wrong · Proposals (each marked applied, left or dropped, with the reason) · Kit feedback · Next week's focus (one or two items). Add one line to `4-trust/change-log.md`: weekly review done, and how many proposals were applied.

Tell the user where the kit feedback is, so their consultant can collect it.
