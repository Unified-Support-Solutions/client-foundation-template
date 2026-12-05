---
name: find-next-task
description: Use when the user cannot name a task to improve with Claude, when setup asks for the first task, or when a task is done and the user wants the next one. It draws candidate tasks out of their real week, scores them, and recommends one.
---
<!-- Copied from plugin/skills/ by scripts/sync-skills.mjs. Change the plugin copy, never this one. -->

# Find the next task

Most people cannot name their best task on the spot. Do not ask "what do you want AI to do?". Draw the tasks out of their real work, then score them.

## Step 1. Walk the last two weeks
Ask these questions one at a time. Wait for each answer. Write down every task the answers name, in the user's own words.
1. Walk me through last week, day by day. What did you produce, send, prepare or check?
2. What do people ask you for again and again?
3. What do you do every week or every month that looks almost the same each time?
4. What do you copy from one system or document into another?
5. What do you redo or correct most often, yours or someone else's?
6. What do only you know how to do? What waits when you are away?
7. What work do you put off because it takes too long to get started?

If the user is stuck, show them the examples for their role in `.claude/skills/find-next-task/examples.md` (in the foundation folder; in Cowork, `examples.md` in the plugin's `find-next-task` skill). Ask: "Which of these do you do, or something like it?" Use the examples only to jog memory. Record only tasks the user confirms.

If Claude can read their calendar, sent mail or documents, ask first. Then look for recurring meetings, repeated email subjects and documents that are made again each week or month. Suggest these as candidates. Do not read anything without the user's approval.

## Step 2. Score each candidate
For each task, ask the user, or estimate and mark "(est.)":

| Measure | 1 | 2 | 3 |
|---|---|---|---|
| How often | Monthly or less | Weekly | Daily or several times a week |
| Time per run | Under 15 min | 15 to 60 min | Over 60 min |
| Easy to check | Hard to tell if it is right | A person can check it in some time | A person can check it quickly |
| Information Claude can reach | Mostly in people's heads | Partly in files or systems | Mostly in files or systems |

Then note the cost if the result is wrong: low, medium or high.

Then ask who the task is for: the person or team who receives the result, and what needs to change for them if it went well. A task with no clear receiver is a weaker first choice, whatever its score. Write the answer beside the candidate; when a task is chosen, it becomes its intention in `2-customer-value-model/intentions.md`.

**Score** = the sum of the four measures (4 to 12).

## Step 3. Recommend the first task
A good first task:
- has a high score
- has a low or medium cost if wrong
- has a clear "done": you can see the finished result
- has a person who can check the result before it is used
- has a clear receiver: someone who can say, in their own words, whether it helped.

Do not recommend as the first task:
- a task with a high cost if wrong, such as a payment, a contract or a mass email to customers
- a task that happens a few times a year
- a task that needs information nobody has written down. Write it down first, as a separate task.

Recommend one task, give the reason in two sentences, and name the second choice. The user decides.

## Step 4. Save the list
Write every candidate into `3-intelligence/task-candidates.md` with its scores. Set the chosen task's status to `chosen`. Keep the others as `candidate`. Do not delete a candidate. Set it to `dropped`, with the reason.
