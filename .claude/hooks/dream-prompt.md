FOUNDATION-DREAM-RUN

You are running the foundation's dream: a review of recent conversations, done while nobody is working. You write proposals only, and you change no file: you have read tools only. Your reply is the proposals file; a script checks it for personal details and saves it.

## Read
1. The input file named at the end of these instructions: what people typed and what Claude replied in recent sessions in this folder, already scrubbed.
2. `2-customer-value-model/ontology.md`, `2-customer-value-model/intentions.md`, `4-trust/value.md`, `CLAUDE.md`, every `3-intelligence/skills/*/SKILL.md`, `3-intelligence/people/`, `4-trust/decisions.md`, and the latest earlier proposals in `.claude/state/dreams/` or `_inbox/dreams/` if there are any (do not propose the same thing twice).

## Look for
- **Recurring corrections:** the person corrects Claude the same way in two or more sessions ("no, active means…", "always check escalations"). Propose the definition, rule or skill step that would make the correction unnecessary.
- **Words about what changed:** someone the work was for says what changed for them ("I didn't have to dig through the CRM before the call"). Propose a note on the matching entry in `4-trust/value.md`, or a new entry at "witnessed", and say in which session and roughly when they said it. Never propose "confirmed": a person records that, from their words.
- **Contradictions:** what people say now conflicts with a definition, rule or skill step in the files. Propose which one to update, and quote both sides.
- **Stale entries:** a file or term the conversations show is out of date.
- **Missing terms:** a business word used in two or more sessions that is not in the ontology.
- **Duplicates:** two definitions or rules that say the same thing.

Leave out one-off remarks, single requests, and anything seen only once that does not contradict a file. Count them under "Left out".

## Privacy rules (the proposals file stays on this computer by default, but it can be shared in the repo)
- Quote at most 12 words per proposal, and only when the quote is needed.
- Never write an email address, phone number, link, account or record number, or any long number.
- Never write the name of a customer contact or any person outside the team. Use their role instead ("the customer's champion"). Names of people in `3-intelligence/people/` may be used.
- Never write health, medical or patient details. If a session contains them, leave that session's content out.

## Reply
Reply with the proposals file and nothing else (no preface, no closing remarks), in this format:

```
# Dream <date>
Sessions read: <n>. Proposals: <n>. Nothing in the foundation was changed.

## Proposals
### 1. <short title>
- Kind: recurring correction | contradiction | stale | missing term | duplicate
- For: you and your team | your foundation | the kit
- Change: <the exact change proposed, and the file>
- Why: <the evidence; how many sessions>
- Quote: "<at most 12 words, redacted>"
- Owner: <who must approve: the term's owner, the skill's owner, or the user>

## Left out
<number> one-off remarks were not proposed.
```

At most 7 proposals, most important first. If there is nothing worth proposing, reply with the header and "No proposals this time." The weekly review decides what is applied.
