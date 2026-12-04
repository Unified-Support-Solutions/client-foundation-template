// SessionStart: orient. Only what CLAUDE.md cannot hold because it changes. Keep it small.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, emit, readStdin, stampSession, changeLogTail, toConfirmCount, skillsIndex, loadOntology, parseEntries, stageOf } from './lib.mjs';

stampSession(readStdin().session_id);

function resultsLine() {
  let rows = [];
  try { rows = fs.readFileSync(path.join(ROOT, '4-trust/results.md'), 'utf8').split(/\r?\n/).filter((l) => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l)); } catch {}
  if (!rows.length) return 'Results: no baseline yet. If the user has no task in mind, use the find-next-task skill to choose one.';
  return `Results (4-trust/results.md), latest:\n${rows.slice(-2).join('\n')}`;
}

function reviewLine() {
  let files = [];
  try { files = fs.readdirSync(path.join(ROOT, '4-trust/reviews')).filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort(); } catch {}
  const last = files.at(-1)?.slice(0, 10);
  const age = last ? Math.floor((Date.now() - Date.parse(last)) / 864e5) : null;
  if (last && age < 7) return '';
  return last ? `Weekly review due: the last one was ${last} (${age} days ago). Offer the weekly-review skill once the user's task is done.` : 'No weekly review yet. Once a task has run, offer the weekly-review skill at the end of the week.';
}

function workingLine() {
  try {
    const p = path.join(ROOT, '.claude/state/working.md');
    const st = fs.statSync(p); const txt = fs.readFileSync(p, 'utf8').trim();
    if (!txt || Date.now() - st.mtimeMs > 2 * 864e5) return '';
    return `Work in progress (.claude/state/working.md):\n${txt.split(/\r?\n/).slice(0, 6).join('\n').slice(0, 400)}\nAsk the user whether to continue it.`;
  } catch { return ''; }
}

// What landed, and for whom: only the entries still waiting on someone.
function valueLine() {
  let v = []; try { v = parseEntries(fs.readFileSync(path.join(ROOT, '4-trust/value.md'), 'utf8')); } catch { return ''; }
  const waiting = v.filter((e) => ['expected', 'witnessed', 'shown'].includes(stageOf(e)));
  if (!waiting.length) return '';
  return `Value (4-trust/value.md): ${waiting.length} entr${waiting.length === 1 ? 'y' : 'ies'} not yet confirmed by the person it was for:\n${waiting.slice(-3).map((e) => `- ${e.name} (${stageOf(e)}, for ${e.fields.for || 'unknown'})`).join('\n')}\nIf their own words about it appear in this session, offer to record them. Never confirm an entry yourself.`;
}

// Catch up with the team's shared copy. Fetch (a few seconds at most, never a password prompt). Bring in the
// team's new work only when that is safe: nothing changed here and nothing here is unshared. Otherwise say
// what is waiting. Never merge, rebase or push. Turn it off on one computer with:
//   git config foundation.catchup false
function syncLine() {
  const git = (args, timeout = 8000) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || 'ssh -o BatchMode=yes -o ConnectTimeout=5' } });
  if (git(['rev-parse', '--is-inside-work-tree']).stdout.trim() !== 'true') return '';
  if (git(['config', '--get', 'foundation.catchup']).stdout.trim() === 'false') return '';
  const up = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (up.status !== 0) return 'Shared copy: this folder is not connected to a shared copy (no upstream branch), so teammates\' changes cannot arrive here. If others use this foundation, set one up (setup Step 10).';
  const gitDir = git(['rev-parse', '--git-dir']).stdout.trim();
  if (['MERGE_HEAD', 'rebase-merge', 'rebase-apply'].some((f) => fs.existsSync(path.resolve(ROOT, gitDir, f)))) return 'Shared copy: a merge or rebase is in progress, so nothing was brought in. Finish it first.';
  const f = git(['fetch', '--quiet']);
  const reach = f.status === 0 ? '' : 'Shared copy: could not be reached (offline, or signed out), so whether teammates changed anything is unknown. ';
  const [ahead, behind] = git(['rev-list', '--left-right', '--count', 'HEAD...@{u}']).stdout.trim().split(/\s+/).map(Number);
  const dirty = git(['status', '--porcelain', '--untracked-files=no']).stdout.trim();
  const who = (range) => [...new Set(git(['log', '--format=%an', range]).stdout.trim().split('\n').filter(Boolean))].join(', ');
  if (behind > 0 && ahead === 0 && !dirty) {
    const names = who('HEAD..@{u}');
    const m = git(['merge', '--ff-only', '--quiet', '@{u}']);
    if (m.status === 0) return `${reach}Shared copy: brought in ${behind} change(s) from the team (${names || 'unknown'}). Your copy is up to date.`;
    return `${reach}Shared copy: ${behind} change(s) from the team (${names || 'unknown'}) could not be brought in automatically. Run git pull and read what it says.`;
  }
  const parts = [];
  if (behind > 0) parts.push(`${behind} change(s) from the team (${who('HEAD..@{u}') || 'unknown'}) are not here yet. They were not brought in, because ${dirty ? 'this copy has changes that are not committed' : 'this copy has commits that are not shared'}. Offer to help the user commit, then pull.`);
  if (ahead > 0) parts.push(`${ahead} change(s) made here are not shared with the team yet. Offer to push them, so teammates see them.`);
  if (!parts.length) return reach ? reach.trim() : '';
  return `${reach}Shared copy: ${parts.join(' ')}`;
}

// Setup mode: while the shared rules still have blanks, the first thing this session does is the guided setup.
function setupLine() {
  for (const f of ['FOUNDATION.md', 'CLAUDE.md']) {
    let t = ''; try { t = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { continue; }
    if (f === 'CLAUDE.md' && fs.existsSync(path.join(ROOT, 'FOUNDATION.md'))) continue;
    if (/\{\{(COMPANY|TEAM|PRIORITIES|SYSTEMS)\}\}/.test(t)) return `SETUP NOT DONE: ${f} still has blanks. Whatever the user's first message says, start the setup-foundation skill now: welcome them, say in two or three plain sentences what this folder is for, and ask whether they are ready to begin. Do not ask them to type a command.`;
  }
  return '';
}

const setup = setupLine();
const sync = syncLine();
const log = changeLogTail(5);
const skills = skillsIndex();
const terms = loadOntology();
const parts = [
  'FOUNDATION ORIENTATION',
  setup,
  sync,
  workingLine(),
  log.length ? `Last changes (4-trust/change-log.md):\n${log.join('\n')}` : 'No changes logged yet.',
  (() => { const tc = terms.filter((t) => !['confirmed', 'retired'].includes((t.status || '').toLowerCase())).length; const all = toConfirmCount(); return `Still to confirm: ${tc} term(s) in the ontology, plus ${Math.max(all - tc, 0)} other [TO CONFIRM] note(s) across the files. Do not treat them as fact.`; })(),
  resultsLine(),
  valueLine(),
  reviewLine(),
  `Ontology: ${terms.length} terms in 2-customer-value-model/ontology.md. Matching definitions arrive with each prompt.`,
  'Shared skills (in .claude/skills/): setup-foundation, use-the-foundation, foundation-tour, find-next-task, expand-the-foundation, connect-a-system, weekly-review, dream.',
  skills.length ? `Your task skills (3-intelligence/skills/; descriptions in /skills):\n${skills.join('\n')}` : 'No task skills yet.',
];
emit('SessionStart', parts.filter(Boolean).join('\n\n').slice(0, 2000));
