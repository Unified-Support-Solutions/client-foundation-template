---
name: setup-foundation
description: Use when this foundation folder is not set up yet (CLAUDE.md still has blanks such as {{COMPANY}}), when the session briefing says SETUP NOT DONE, or when the user asks to set up, start or onboard the foundation. Walks the person through the whole setup, one step at a time, starting from one task they do again and again.
---
<!-- Copied from plugin/skills/ by scripts/sync-skills.mjs. Change the plugin copy, never this one. -->

# Set up the foundation

The person in front of you may know nothing about this folder. Guide them. They should never need to know a command, a file name or a step number to get through this.

**Open like this, whatever their first message was:**
1. Say in two or three plain sentences what this folder is and why it helps: every new chat with Claude starts from zero; this folder keeps what their business knows (their words, their rules, who approves what) and checks whether the work gets better. We start with one task they do every week.
2. Say the setup takes one sitting, you will ask one question at a time, and nothing is deleted.
3. Ask whether they are ready to start. Then begin Step 1.

**Before Step 1, quietly check two things:**
- Is this folder a git repository (`git rev-parse --is-inside-work-tree`)? If not, ask before running `git init`, and say why: git keeps every earlier version of every file.
- Is CLAUDE.md (or FOUNDATION.md in an existing project) still full of blanks such as `{{COMPANY}}`? If not, setup was already done: say so and offer the `foundation-tour` instead.

**Trust files** (`4-trust/system-access.md`, `decisions.md`, `actions.md`, `value.md`, `dreaming.md`, `read-operations.md`) are changed only with the Edit tool, which shows the change and asks me. Shell writes to them are refused. Before you start, check the permission mode: if the session is in auto mode or skips permissions, tell me that changes needing my approval will be refused until I switch to the default mode.

**How to run the steps.** In the steps below, "me" and "my" mean the person you are guiding. Stop at the end of each step, show them what you did in plain words, and ask before moving on. One question at a time. If they do not know an answer, say that is fine, write `[TO CONFIRM]`, and continue.

**Step 1. Interview me.**
Ask me these questions, one at a time. Wait for each answer.
1. What is your name, your role and your company?
2. What are your two or three priorities for the next 90 days?
3. Who else will use this folder? For each person: name and role.
4. Can our conversations with Claude include regulated personal data? Explain first, in two sentences: regulated data means details about identifiable people that a law protects, such as patient health information, bank or card account numbers, or government ID numbers. Ordinary business content (clients' company names, deals, emails about projects, your own team) is not regulated, so for most teams the answer is no. Also say what it decides: if no, a nightly review of this folder's conversations runs on this computer and suggests improvements; if yes, it stays off (set `Regulated data: yes` and `Dreaming: off` in `4-trust/dreaming.md`).
5. Do you have existing files to bring in? If yes, where are they?

**Step 2. Find my first task.**
Use the `find-next-task` skill (it comes with this folder). Walk through my last two weeks with me, score each task I name, and recommend one first task and a second choice. Save every candidate in `3-intelligence/task-candidates.md`. I choose the task.

**Step 3. Describe the chosen task.**
Ask me these questions about the task I chose, one at a time:
1. How is the task done today? Tell me:
   - how often you do it
   - how long it takes each time
   - how many corrections it usually needs before it is right
   - what is usually missing or wrong.
   If you do not know a number, give your best estimate and say it is an estimate.
2. Which systems, documents and people does the task depend on?
3. Who receives the result of this task, and what needs to change for them when it goes well? Name a person or a team.
4. Which words does the task use that someone new could get wrong? For each word, tell me what it means, the other words people use for it, where it lives in your systems, who knows it best, and the word it gets mixed up with. Three to five words are enough.

**Step 4. Fill in `CLAUDE.md` and `CLAUDE.local.md`.**
`CLAUDE.md` is shared by everyone who uses this folder (in an existing project, the foundation's shared rules are in `FOUNDATION.md`: fill the blanks there). Fill its blanks with the company, the team from Step 1, our shared priorities and the systems. Fill the blanks in `4-trust/change-log.md` too. Use today's date.
Then copy `CLAUDE.local.example.md` to `CLAUDE.local.md` and fill it in for me: my name, role, priorities and how I like to work. It stays on my computer. Each other person makes their own when they first open the folder.
Show me both files.

**Step 5. Record the baseline.**
In `4-trust/results.md`, add a row for the chosen task. Fill in the "Before" column from Step 3, question 1. Mark each estimate as "(est.)". Leave "After" and "Keep?" blank.
Then write the task's intention in `2-customer-value-model/intentions.md` from Step 3, question 3: who it is for, and what needs to change for them. Replace the example. Time saved shows whether the task got faster. The intention is how we will see whether it helped the person it is for.

**Step 6. Build only what the task needs.**
From my answers in Step 3, make:
- `1-data-identity-context/systems.md`: only the systems the task uses
- `3-intelligence/people/`: one short file per person the task depends on
- `2-customer-value-model/ontology.md`: the words from Step 3, question 4. Replace the three example terms. Keep the labels exactly. Set every status to `to-confirm`. Set `source: interview` and leave `checked` blank.
- `4-trust/system-access.md`: one row for each system the task uses. Set `Write` to `ask` with me as the approver, unless I say `no`. Never start at `yes`.
- `3-intelligence/skills/<task-name>/SKILL.md`: the task as a skill. Start with the header (`name`, and a `description` that begins "Use when"). Then add the sections `## Inputs`, `## Steps`, `## Checks before the result is used`, `## Done when` and `## Stop and ask when`, from my answers.
Write only what I told you. Mark anything you do not know as `[TO CONFIRM]`. Do not fill the other layers yet. Start each file you write with `owner:` and `checked:` lines; use today's date for `checked` only where I confirmed the content.

**Step 7. Run the task once, for real.**
Use the skill on this week's real instance of the task. Separate fact from assumption. Name the source of each fact. Flag anything missing. Then I check the result. Record in `4-trust/results.md`:
- the time it took, including my check
- the corrections I made
- what was still missing.
Then ask me: "Is this better than before? Keep, change or drop?" Write my answer in "Keep?".
If the result went to the person it is for, add an entry to `4-trust/value.md` at "expected" (or "witnessed", with where it happened). Replace the example. When they say what changed for them, I record their words.
Then save this run as the skill's first test case: copy the input to `3-intelligence/skills/<task-name>/evals/first-run/input.md`, with private details changed. Ask me what a good result must include, must not include and must flag, and write my answers in `expected.md` with `written by:` and my name. Do not write the checklist yourself.

**Step 8. Bring in my existing files.**
If I gave you files in Step 1, question 5, do not move them yet. Make a table with three columns: the file, the layer it belongs to, and the reason. Mark a file as "unsure" if it fits two layers or none. Wait for my approval. Then copy the approved files into their folders, and copy the unsure files into `_inbox/`.

**Step 9. Check for sensitive material.**
Search the whole folder for passwords, tokens, API keys, `.env` files, login files and personal data about customers or patients. List each file and the reason. Do not open or print a secret value. Do not copy these files into the foundation.

**Step 10. Connect the other surfaces.**
Rename this folder's plugin from `client-foundation` to `<company>-foundation` in `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`, and set the marketplace `owner` name to my company. Then:
- **In Claude Code nothing is needed.** The shared skills come with this folder (`.claude/skills/`), and the automatic checks run from `.claude/settings.json`.
- **Cowork, if I use it.** In the Claude desktop app, open Customize > Plugins, add the marketplace `Unified-Support-Solutions/client-foundation-kit` and install **foundation**, then add this folder as the working folder. Tell me plainly: in Cowork the skills carry the rules, but the automatic checks that run in Claude Code are not documented to run there, so changes in connected apps rely on the skill's instructions and my approval.
- **Sharing with the team.** If others will use this folder, it lives in a private GitHub repo my company owns. Each person opens their own copy in Claude Code. Never add this folder itself as a marketplace or plugin by its path: Claude Code then protects every file in it and refuses to edit them.

**Step 11. Report.**
Give me one page:
- the before and after for the task, from `4-trust/results.md`
- who the task is for, and what needs to change for them
- what you built, and what is still `[TO CONFIRM]`
- the files you brought in, and the files in `_inbox/`
- anything sensitive from Step 9
- the second-choice task from `3-intelligence/task-candidates.md`, as the next task.

Then, unless I answered yes to regulated data, turn on dreaming as the kit does at install: run `node .claude/hooks/dream.mjs --schedule`. Inside Claude Code's sandbox this is expected to fail, because the sandbox does not allow writing the schedule to `~/Library/LaunchAgents`. If it fails, ask me to approve running that one command outside the sandbox, or give me the line it prints to run in Terminal. Do not try other ways around it. Proposals stay on my computer (`.claude/state/dreams/`). Record the choice in `4-trust/decisions.md`. Then add one line to `4-trust/change-log.md` for this setup. Last, run `node .claude/hooks/check.mjs --live` and show me the result. Fix every FAIL line before you stop. The WARN lines are my next steps.

Do not delete anything at any step.

**At the end:** offer the foundation tour (the `foundation-tour` skill). It shows each safeguard working on their own computer.

**After setup:** run the same task through the skill the next two or three times it comes up, and add a row to `4-trust/results.md` each time. If the upkeep takes longer than the time the skill saves, make the skill simpler or drop it. When the task is settled, use the `find-next-task` skill again to choose the next one.
