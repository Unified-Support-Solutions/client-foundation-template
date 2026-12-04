// Gather the evidence for a weekly review, straight from the files. Prints JSON.
//   node .claude/hooks/week-data.mjs            the last 7 days
//   node .claude/hooks/week-data.mjs --days 14
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.CLAUDE_PROJECT_DIR || path.resolve(dir, '../..');
process.env.CLAUDE_PROJECT_DIR = root;
const { loadOntology, parseEntries, stageOf } = await import('./lib.mjs');
const i = process.argv.indexOf('--days');
const days = i > 0 ? Number(process.argv[i + 1]) || 7 : 7;
const to = new Date(); const from = new Date(to - days * 864e5);
const iso = (d) => d.toISOString().slice(0, 10);
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
const rows = (p) => rd(p).split(/\r?\n/).filter((l) => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l));
const inWeek = (l) => { const d = l.match(/\d{4}-\d{2}-\d{2}/)[0]; return d >= iso(from) && d <= iso(to); };

const results = rows('4-trust/results.md').map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
const byTask = {};
for (const r of results) (byTask[r[1]] ||= []).push({ date: r[0], before: r[2], after: r[3], keep: r[4] });

const terms = loadOntology();
const stale = terms.filter((t) => (t.status || '').toLowerCase() === 'confirmed' && (!/^\d{4}-\d{2}-\d{2}$/.test(t.checked || '') || Date.now() - Date.parse(t.checked) > 90 * 864e5)).map((t) => t.term);

let check = [];
const c = spawnSync('node', [path.join(dir, 'check.mjs'), '--quick'], { encoding: 'utf8', timeout: 60000, env: process.env });
check = (c.stdout || '').split(/\r?\n/).filter((l) => /^(WARN|FAIL)/.test(l));
if (c.error || !/ pass, \d+ warn, \d+ fail/.test(c.stdout || '')) check = [`FAIL  the health check did not finish (${c.error ? c.error.message : `exit ${c.status}`}); its warnings are unknown`];

let inbox = [];
try { inbox = fs.readdirSync(path.join(root, '_inbox')).filter((f) => f !== 'README.md'); } catch {}
let evals = [];
try { evals = fs.readdirSync(path.join(root, '.claude/state')).filter((f) => f.startsWith('eval-') && !f.endsWith('.previous.md')).map((f) => ({ file: f, ran: iso(fs.statSync(path.join(root, '.claude/state', f)).mtime) })); } catch {}
let dreams = [];
for (const dd of ['.claude/state/dreams', '_inbox/dreams']) try { dreams.push(...fs.readdirSync(path.join(root, dd)).filter((f) => /^\d{4}-\d{2}-\d{2}(-[\w-]+)?\.md$/.test(f) && f.slice(0, 10) >= iso(from) && f.slice(0, 10) <= iso(to)).map((f) => `${dd}/${f}`)); } catch {}
let reviews = [];
try { reviews = fs.readdirSync(path.join(root, '4-trust/reviews')).filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort(); } catch {}

const valueEntries = parseEntries(rd('4-trust/value.md'));
const touched = (e) => [e.fields.opened || '', ...e.notes.map((n) => n.slice(0, 10)), ...(e.fields['their words'] || '').match(/\d{4}-\d{2}-\d{2}/g) || []].some((d) => d >= iso(from) && d <= iso(to));
const out = {
  period: { from: iso(from), to: iso(to), days },
  last_review: reviews.at(-1) || null,
  change_log_this_period: rows('4-trust/change-log.md').filter(inWeek),
  results_this_period: results.filter((r) => r[0] >= iso(from) && r[0] <= iso(to)).map((r) => ({ date: r[0], task: r[1], before: r[2], after: r[3], keep: r[4] })),
  results_by_task_all_time: byTask,
  intentions: parseEntries(rd('2-customer-value-model/intentions.md')).map((e) => ({ name: e.name, for: e.fields.for || '', hope: e.fields.hope || '' })),
  value_entries_this_period: valueEntries.filter(touched).map((e) => ({ name: e.name, for: e.fields.for || '', intention: e.fields.intention || '', stage: stageOf(e), expected: e.fields.expected || '', their_words: e.fields['their words'] || '', notes: e.notes })),
  value_entries_waiting: valueEntries.filter((e) => ['expected', 'witnessed', 'shown'].includes(stageOf(e))).map((e) => ({ name: e.name, for: e.fields.for || '', stage: stageOf(e), opened: e.fields.opened || '' })),
  decisions_this_period: rows('4-trust/decisions.md').filter(inWeek),
  outside_system_actions_this_period: rows('4-trust/actions.md').filter(inWeek),
  terms: { total: terms.length, to_confirm: terms.filter((t) => (t.status || '').toLowerCase() !== 'confirmed' && (t.status || '').toLowerCase() !== 'retired').map((t) => `${t.term} (owner: ${t.owner || 'none'})`), stale_confirmed: stale },
  task_candidates: rd('3-intelligence/task-candidates.md').split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|\s*(Task|---)/.test(l)),
  inbox,
  dream_files_this_period: dreams,
  evals_last_run: evals,
  check_warnings_and_failures: check,
};
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
