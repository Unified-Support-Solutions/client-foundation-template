---
name: connect-a-system
description: Use when the user wants Claude to read from or work in an outside system (CRM, email, calendar, drive, Slack, a data warehouse), asks about MCP or connectors, or asks why the foundation is still needed when Claude can connect to their tools.
---
<!-- Copied from plugin/skills/ by scripts/sync-skills.mjs. Change the plugin copy, never this one. -->

# Connect a system

## Why the foundation still matters with connected apps
Say this in your own words, short:
- A connected app (MCP) answers **"what is true right now"**: the deals, the emails, the numbers.
- The foundation answers **"what does it mean, what are the rules, and what did we learn"**.
- Without the foundation, Claude reads raw data and guesses. Example: it counts "active customers" with its own definition, not the team's.
- Without connected apps, the foundation goes out of date, because people copy data into it.
- Together: the ontology's `lives in` line tells Claude where a term lives. `4-trust/system-access.md` says what Claude may change. Skills say how the work is done. In Claude Code, the system guard stops changes the rules do not allow.

## Step 1. Is it connected?
- In Claude Code, run `/mcp` and look for the system.
- Apps connected on the Claude account (Customize > Connectors on claude.ai) can also appear in Claude Code.
- If the system is not there, tell the user how to add it: on claude.ai under Connectors, or ask their administrator. Do not ask for a password or an API key in chat.

## Step 2. Set the rules first
Add a row to `4-trust/system-access.md` before any use:
- **Connector**: the name as it appears in `/mcp`, lower case.
- **Read**: `yes`.
- **Write**: `ask`, with the user as approver. Never start at `yes`.
Add a line to `4-trust/decisions.md`: the system was connected, by whom, with Write set to `ask`.

## Step 3. Link meaning to it
For each ontology term that lives in this system, check that `lives in` names the system, the object and the field. Ask the user to confirm the field. Leave the term at `to-confirm` until its owner confirms it.

## Step 4. Prove it with one read
Run one small read that a person can check, such as "count the active customers" with the ontology's definition. Show the result, the definition you used, and where the data came from. Ask the user if the number looks right. Record the read in `4-trust/change-log.md`.

## Step 5. Later: allowing changes
Do not suggest `Write: yes` until `4-trust/results.md` shows the work in this system is reliable. When the user decides to allow it, record the decision in `4-trust/decisions.md`.
