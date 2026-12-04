---
name: dream
description: Use when the user asks about dreaming, asks Claude to review recent conversations for lessons, wants to run the dream now, turn it on or off, or check when it last ran. The dream reads recent sessions while nobody is working and writes improvement proposals; it never changes the foundation.
---
<!-- Copied from plugin/skills/ by scripts/sync-skills.mjs. Change the plugin copy, never this one. -->

# Dream

When dreaming is on (`4-trust/dreaming.md`), it runs every night at 02:00 on this computer. It reads what people typed and what Claude replied in this folder's recent sessions, after scrubbing common personal details. It compares that with the files and proposes improvements: corrections that keep coming back, contradictions with a definition or rule, stale entries, missing terms, duplicates. The model can only read; a script scrubs its reply (names of people outside the team, contact details, IDs, health details) and saves it, by default only on this computer in `.claude/state/dreams/` (not shared, not in git). Nothing else changes. Settings are in `4-trust/dreaming.md`: on or off, whether the conversations can hold regulated data (then dreaming stays off unless a named person approves it), and whether proposals are shared in the repo (`_inbox/dreams/`). The scrub is best effort: it catches common personal details, not all of them. The weekly review decides which proposals to apply.

In Claude Code:
- **Run it now:** `node .claude/hooks/dream.mjs`. With no new sessions it stops at once, at no cost.
- **See what it would read, without running it:** `node .claude/hooks/dream.mjs --dry-run`.
- **When did it last run, and is it scheduled:** `node .claude/hooks/dream.mjs --status`.
- **Turn it off or on:** `--unschedule` / `--schedule`. "Off" is remembered: install and upgrade leave it off. Record the change in `4-trust/decisions.md`.

When you show a dream file to the user, say that its proposals are suggestions from past conversations, and that nothing changes until they approve a proposal in the weekly review.

By default the proposals file is saved only on this computer, in `.claude/state/dreams/`, which git ignores; it is not shared with the team. If `4-trust/dreaming.md` says `Proposals: repo`, it goes to `_inbox/dreams/` and is shared. Either way, if a proposal contains a name, number or detail that should not be kept, tell the user and offer to remove it from the file.

Dreaming runs only when `4-trust/dreaming.md` says `Dreaming: on` and answers the regulated-data question: `Regulated data: no`, or `yes` with a named person under `Regulated approved by`. Otherwise it stays off; say which line is missing.

In Chat the dream does not run. Say so, and offer the weekly review instead.
