# System access

What Claude may do in each outside system. Claude reads this before it uses a connected app. If a system is not listed, Claude may read only, and must ask before any change.

- **Connector**: the name of the connected app as Claude sees it, for example `hubspot`, `gmail`, `slack`. Lower case.
- **Read**: `yes` or `no`.
- **Write**: `no` (never), `ask` (ask the approver every time) or `yes` (allowed without asking).
- **Approver**: the person who approves a change. Their file is in `3-intelligence/people/`.

Start every system at `Write: no` or `Write: ask`. Change it to `yes` only after the results show the work is reliable, and record that decision in `decisions.md`.

| System | Connector | Read | Write | Approver | Notes |
|---|---|---|---|---|---|
