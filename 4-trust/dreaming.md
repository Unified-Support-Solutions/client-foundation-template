# Dreaming

Settings for the foundation's dream: a nightly review of recent conversations that proposes improvements. Changing this file asks for approval; record the reason in `decisions.md`.

- Dreaming: on
- Regulated data: no
- Regulated approved by: none
- Proposals: local

**Dreaming:** `on` or `off`. Every run checks this line first.
**Regulated data:** `yes` if this foundation's conversations can include health, financial or similar regulated personal data, `no` if they cannot. Dreaming runs only with an explicit answer here. With `yes`, it runs only if **Regulated approved by** names the person who decided to allow it (record the decision in `decisions.md`).
**Proposals:** `local` keeps proposals on this computer in `.claude/state/dreams/` (not shared, not in git). `repo` writes them to `_inbox/dreams/`, shared with the team in the repository. The scrub removes common personal details before saving, but it cannot catch everything: use `repo` only when the conversations hold no regulated data.
