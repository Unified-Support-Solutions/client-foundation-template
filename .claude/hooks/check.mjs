// Foundation check: is this client's setup complete and working?
// Run: node .claude/hooks/check.mjs          (structure, content, hooks)
//      node .claude/hooks/check.mjs --load   (what a new session loads at startup; no model call)
//      node .claude/hooks/check.mjs --live   (the load, plus a real Claude Code session; costs one short call)
//      node .claude/hooks/check.mjs --evals  (runs each task skill on its saved examples; one call per case)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '../..');
process.env.CLAUDE_PROJECT_DIR = root;
const { loadOntology, lintOntology, parseExpected, scoreEval, parseEntries, valueProblems, stageOf, VALUE_STAGES, parseContextUsage } = await import('./lib.mjs');
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return null; } };
const counts = { PASS: 0, WARN: 0, FAIL: 0 };
const say = (lvl, msg) => { counts[lvl]++; console.log(`${lvl.padEnd(4)}  ${msg}`); };

console.log('STRUCTURE');
const layers = ['1-data-identity-context', '2-customer-value-model', '3-intelligence', '4-trust', '5-interface'];
for (const l of layers) {
  if (!fs.existsSync(path.join(root, l))) say('FAIL', `${l}/ is missing`);
  else if (!rd(`${l}/README.md`)) say('WARN', `${l}/README.md is missing`);
  else say('PASS', `${l}/ with README`);
}
const stray = !fs.existsSync(path.join(root, 'FOUNDATION.md')) && fs.readdirSync(root).filter((f) => !f.startsWith('.') && !layers.includes(f) && !['_inbox', 'CLAUDE.md', 'CLAUDE.local.md', 'CLAUDE.local.example.md', 'README.md', 'node_modules'].includes(f));
stray === false ? say('PASS', 'existing project: its own files are left where they are') : stray.length ? say('WARN', `files outside a layer: ${stray.join(', ')} (move them or put them in _inbox/)`) : say('PASS', 'nothing outside the layers');

console.log('\nPERSONALISED');
const importMode = /^@FOUNDATION\.md\s*$/m.test(rd('CLAUDE.md') || '') && !!rd('FOUNDATION.md');
if (importMode) console.log('NOTE  Installed into an existing project: the foundation rules are in FOUNDATION.md, loaded by @FOUNDATION.md in CLAUDE.md.');
const claude = importMode ? rd('FOUNDATION.md') : rd('CLAUDE.md');
if (!claude) say('FAIL', 'CLAUDE.md is missing');
else {
  const blanks = claude.match(/\{\{[A-Z_]+\}\}/g) || [];
  blanks.length ? say('FAIL', `${importMode ? 'FOUNDATION.md' : 'CLAUDE.md'} still has blanks: ${[...new Set(blanks)].join(' ')}. Open Claude Code in this folder and say hi: the guided setup starts.`) : say('PASS', `${importMode ? 'FOUNDATION.md' : 'CLAUDE.md'} filled in`);
}
const local = rd('CLAUDE.local.md');
if (!local) say('WARN', 'no CLAUDE.local.md on this computer: copy CLAUDE.local.example.md and fill in who you are');
else (local.match(/\{\{[A-Z_]+\}\}/g) || []).length ? say('WARN', 'CLAUDE.local.md still has blanks') : say('PASS', 'CLAUDE.local.md filled in (this computer only)');
{
  const inGit = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: root, encoding: 'utf8' }).stdout.trim() === 'true';
  if (!inGit) /(^|\n)CLAUDE\.local\.md/.test(rd('.gitignore') || '') ? say('WARN', 'not a git repo yet: .gitignore names CLAUDE.local.md, but git cannot confirm it') : say('FAIL', '.gitignore does not keep CLAUDE.local.md private');
  else {
    // The real destinations: the private profile, dream proposals, and the per-run dream input and names.
    for (const f of ['CLAUDE.local.md', '.claude/state/dreams/check-probe.md', '.claude/state/dream-input-check-probe.md', '.claude/state/dream-names-check-probe.json']) {
      const ignored = spawnSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: root }).status === 0;
      const tracked = spawnSync('git', ['ls-files', '--error-unmatch', f], { cwd: root }).status === 0;
      tracked ? say('FAIL', `${f} is tracked by git: remove it from the index (git rm --cached ${f}); the ignore rule does not untrack it`) : ignored ? say('PASS', `git keeps ${f.replace('check-probe', '*')} private`) : say('FAIL', `git does not ignore ${f.replace('check-probe', '*')}: check .gitignore for a "!" rule`);
    }
    const trackedState = spawnSync('git', ['ls-files', '.claude/state'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    trackedState ? say('FAIL', `files in .claude/state are tracked by git: ${trackedState.split(/\r?\n/).slice(0, 5).join(', ')} (git rm --cached them)`) : say('PASS', 'nothing in .claude/state is tracked by git');
  }
}
const logRows = (rd('4-trust/change-log.md') || '').split(/\r?\n/).filter((l) => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l));
logRows.length ? say('PASS', `change log has ${logRows.length} dated entr${logRows.length === 1 ? 'y' : 'ies'}`) : say('WARN', 'change log has no dated entries yet');
rd('1-data-identity-context/systems.md') ? say('PASS', 'systems list exists') : say('WARN', '1-data-identity-context/systems.md not started');
let people = [];
try { people = fs.readdirSync(path.join(root, '3-intelligence/people')).filter((f) => f.endsWith('.md')); } catch {}
people.length ? say('PASS', `${people.length} people in 3-intelligence/people/`) : say('WARN', 'no people in 3-intelligence/people/ yet');

console.log('\nRESULTS (does the work get better?)');
const rows = (rd('4-trust/results.md') || '').split(/\r?\n/).filter((l) => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
if (!rd('4-trust/results.md')) say('FAIL', '4-trust/results.md is missing');
else if (!rows.length) say('WARN', 'no baseline yet: pick one recurring task and record how it is done today');
else {
  const tasks = [...new Set(rows.map((r) => r[1]))];
  say('PASS', `${tasks.length} task(s) with a baseline: ${tasks.join(', ')}`);
  const measured = rows.filter((r) => r[3]);
  measured.length ? say('PASS', `${measured.length} run(s) measured against the baseline`) : say('WARN', 'baseline recorded, but no run measured yet: run the task through its skill and fill in After');
  const open = rows.filter((r) => r[3] && !r[4]);
  if (open.length) say('WARN', `${open.length} run(s) with no keep / change / drop decision`);
  const lastDate = rows.map((r) => r[0]).sort().pop();
  if (Date.now() - Date.parse(lastDate) > 30 * 864e5) say('WARN', `no result logged since ${lastDate}: is the skill still in use?`);
}
const cand = (rd('3-intelligence/task-candidates.md') || '').split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|\s*(Task|---)/.test(l));
if (!rd('3-intelligence/task-candidates.md')) say('FAIL', '3-intelligence/task-candidates.md is missing');
else if (!cand.length) say('WARN', 'no task candidates yet: run the find-next-task skill');
else {
  const chosen = cand.filter((l) => /\|\s*(chosen|in use)\b[^|]*\|\s*$/i.test(l)).length;
  const open = cand.filter((l) => /\|\s*candidate\b[^|]*\|\s*$/i.test(l)).length;
  say(chosen ? 'PASS' : 'WARN', `${cand.length} task candidate(s), ${chosen} chosen or in use${chosen ? '' : ': choose one'}`);
  if (!open) say('WARN', 'no candidate left for the next task: run find-next-task again');
}
{
  let rv = [];
  try { rv = fs.readdirSync(path.join(root, '4-trust/reviews')).filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort(); } catch {}
  const last = rv.at(-1)?.slice(0, 10);
  if (last) Date.now() - Date.parse(last) > 14 * 864e5 ? say('WARN', `no weekly review since ${last}: run the weekly-review skill`) : say('PASS', `last weekly review ${last}`);
  else if (rows.length) say('WARN', 'no weekly review yet: run the weekly-review skill at the end of the week');
}
{
  const ds = spawnSync(process.execPath, [path.join(dir, 'dream.mjs'), '--status'], { encoding: 'utf8', env: process.env, timeout: 30000 });
  let st = null; try { st = JSON.parse(ds.stdout); } catch {}
  if (!st) say('WARN', 'could not read the dream status');
  else if (!st.scheduled && st.scheduler_unreadable) say('PASS', 'dreaming: the schedule file is in place, but the scheduler cannot be read from inside the sandbox, so whether it is loaded cannot be confirmed here. Run node .claude/hooks/dream.mjs --status in Terminal to be sure.');
  else if (!st.scheduled) say('WARN', 'dreaming is not scheduled on this computer: node .claude/hooks/dream.mjs --schedule (or record a decision to keep it off)');
  else if (st.last_run && Date.now() - Date.parse(st.last_run) > 3 * 864e5) say('WARN', `dreaming is scheduled but last ran ${st.last_run.slice(0, 10)}: check .claude/state/dream.err.log`);
  else say('PASS', `dreaming scheduled${st.last_run ? `, last run ${st.last_run.slice(0, 10)}` : ', not run yet'}`);
}
let taskSkills = [];
try { taskSkills = fs.readdirSync(path.join(root, '3-intelligence/skills'), { withFileTypes: true }).filter((e) => e.isDirectory() && !['use-the-foundation', 'find-next-task', 'foundation-tour', 'expand-the-foundation', 'connect-a-system', 'weekly-review', 'dream'].includes(e.name)).map((e) => e.name); } catch {}
taskSkills.length ? say('PASS', `${taskSkills.length} task skill(s): ${taskSkills.join(', ')}`) : say('WARN', 'no task skill yet: turn the first task into 3-intelligence/skills/<task>/SKILL.md');
const evalCases = [];
for (const s of taskSkills) {
  const ed = path.join(root, '3-intelligence/skills', s, 'evals');
  let cases = [];
  try { cases = fs.readdirSync(ed, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch {}
  if (!cases.length) { say('WARN', `skill ${s} has no evals: save one real input and its owner's checklist in 3-intelligence/skills/${s}/evals/<case>/`); continue; }
  for (const c of cases) {
    const inp = rd(`3-intelligence/skills/${s}/evals/${c}/input.md`);
    const exp = rd(`3-intelligence/skills/${s}/evals/${c}/expected.md`);
    if (!inp || !exp) { say('FAIL', `eval ${s}/${c} needs both input.md and expected.md`); continue; }
    const e = parseExpected(exp);
    if (!e.writtenBy) say('FAIL', `eval ${s}/${c}: expected.md has no "written by:" line. The task owner writes it, not Claude.`);
    else if (!(e.include.length + e.exclude.length + e.flag.length)) say('FAIL', `eval ${s}/${c}: expected.md has nothing to score`);
    else { say('PASS', `eval ${s}/${c} ready (written by ${e.writtenBy})`); evalCases.push({ s, c, inp, e }); }
  }
}
for (const s of taskSkills) {
  const md = rd(`3-intelligence/skills/${s}/SKILL.md`) || '';
  const missing = ['Done when', 'Stop and ask when'].filter((h) => !new RegExp(`^##\\s+${h}`, 'mi').test(md));
  missing.length ? say('WARN', `skill ${s} has no "${missing.join('" or "')}" section: Claude needs to know when to stop`) : say('PASS', `skill ${s} says when it is done and when to stop`);
}

console.log('\nVALUE (did it land, and for whom?)');
{
  const intents = parseEntries(rd('2-customer-value-model/intentions.md') || '');
  const vfile = rd('4-trust/value.md');
  const entries = parseEntries(vfile || '');
  if (!rd('2-customer-value-model/intentions.md')) say('WARN', '2-customer-value-model/intentions.md is missing: upgrade the foundation to add it');
  else if (intents.length) say('PASS', `${intents.length} intention(s): who the work is for, and what needs to change for them`);
  else say('WARN', rows.length ? 'tasks are running, but no intention is written: who is this work for, and what needs to change for them? (2-customer-value-model/intentions.md)' : 'no intention written yet: when you choose a task, write who it is for and what needs to change for them');
  if (!vfile) say('WARN', '4-trust/value.md is missing: upgrade the foundation to add it');
  else {
    const problems = valueProblems(entries);
    problems.length ? say('FAIL', `4-trust/value.md: ${problems.join(' ')}`) : say('PASS', entries.length ? 'every entry in 4-trust/value.md names who it is for, and every confirmed one quotes them with a source' : '4-trust/value.md is ready (no entries yet)');
    if (entries.length) console.log(`NOTE  Entries by stage: ${VALUE_STAGES.map((s) => `${entries.filter((e) => stageOf(e) === s).length} ${s}`).join(', ')}. A count to read, not a score.`);
    const old = entries.filter((e) => stageOf(e) === 'expected' && /^\d{4}-\d{2}-\d{2}$/.test(e.fields.opened || '') && Date.now() - Date.parse(e.fields.opened) > 30 * 864e5 && !e.notes.some((n) => Date.now() - Date.parse(n.slice(0, 10)) <= 30 * 864e5));
    if (old.length) say('WARN', `${old.length} entr${old.length === 1 ? 'y has' : 'ies have'} waited at "expected" for over 30 days with no note: ${old.map((e) => e.name).join(', ')}. Did it land? Add a dated line either way.`);
  }
}

console.log('\nTRUST');
const tableRows = (f, head) => (rd(f) || '').split(/\r?\n/).filter((l) => /^\|/.test(l) && !new RegExp(`^\\|\\s*(${head}|---)`).test(l));
if (!rd('4-trust/system-access.md')) say('FAIL', '4-trust/system-access.md is missing');
else {
  const sys = tableRows('4-trust/system-access.md', 'System');
  sys.length ? say('PASS', `${sys.length} system(s) with access rules`) : say('WARN', 'no systems in 4-trust/system-access.md: list each connected app, starting at Write: no or ask');
  const open = sys.filter((l) => /\|\s*yes\s*\|[^|]*\|[^|]*\|\s*$/i.test(l) || /\|\s*[^|]*\|\s*[^|]*\|\s*[^|]*\|\s*yes\s*\|/i.test(l));
  if (open.length && !tableRows('4-trust/decisions.md', 'Date').length) say('WARN', 'a system allows writes without asking, but no decision is recorded in 4-trust/decisions.md');
}
rd('4-trust/actions.md') ? say('PASS', 'actions log exists (4-trust/actions.md)') : say('WARN', '4-trust/actions.md is missing: changes in outside systems are not being recorded');
rd('4-trust/decisions.md') ? say('PASS', `decisions record exists (${tableRows('4-trust/decisions.md', 'Date').length} decision(s))`) : say('FAIL', '4-trust/decisions.md is missing');

console.log('\nFRESHNESS (context rot)');
const KIT_SKILLS = ['use-the-foundation', 'find-next-task', 'foundation-tour', 'expand-the-foundation', 'connect-a-system', 'weekly-review', 'dream'];
const LOGS = ['README.md', 'ontology.md', 'change-log.md', 'results.md', 'decisions.md', 'system-access.md', 'task-candidates.md'];
const knowledge = [];
const walkK = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name); const rel = path.relative(root, p);
    if (e.isDirectory()) { if (e.name === 'evals' || e.name === 'examples' || KIT_SKILLS.includes(e.name)) continue; walkK(p); }
    else if (e.name.endsWith('.md') && !LOGS.includes(e.name)) knowledge.push(rel);
  }
};
for (const l of layers) { try { walkK(path.join(root, l)); } catch {} }
const noDate = [], old = [];
for (const f of knowledge) {
  const m = (rd(f) || '').match(/^checked:\s*(\d{4}-\d{2}-\d{2})/m);
  if (!m) noDate.push(f); else if (Date.now() - Date.parse(m[1]) > 90 * 864e5) old.push(`${f} (${m[1]})`);
}
const few = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? ` and ${a.length - 5} more` : '');
if (!knowledge.length) say('PASS', 'no written knowledge files yet');
else {
  noDate.length ? say('WARN', `${noDate.length} knowledge file(s) with no "checked:" date: ${few(noDate)}`) : say('PASS', `all ${knowledge.length} knowledge file(s) have a checked date`);
  if (old.length) say('WARN', `${old.length} knowledge file(s) not checked in 90 days: ${few(old)}. Ask each owner to confirm or update.`);
}
const SIZE = { shared: 12000, local: 4000 };
const sharedFile = importMode ? 'FOUNDATION.md' : 'CLAUDE.md';
const sharedLen = (rd(sharedFile) || '').length, localLen = (rd('CLAUDE.local.md') || '').length;
sharedLen > SIZE.shared ? say('WARN', `${sharedFile} is ${sharedLen} characters (limit ${SIZE.shared}). It loads in every session: move detail into the layer files and keep the rules short.`) : say('PASS', `${sharedFile} size ${sharedLen} of ${SIZE.shared} characters`);
if (localLen > SIZE.local) say('WARN', `CLAUDE.local.md is ${localLen} characters (limit ${SIZE.local}). Keep it to who you are, your priorities and how you like to work.`);

console.log('\nONTOLOGY');
const terms = loadOntology();
const { errors, warnings } = lintOntology();
errors.forEach((e) => say('FAIL', e));
warnings.forEach((w) => say('WARN', w));
const examples = terms.filter((t) => /kit example/i.test(t.source || ''));
examples.length ? say('WARN', `${examples.length} kit example term(s) still in place: replace them with your own`) : say('PASS', 'example terms replaced');
const conf = terms.filter((t) => (t.status || '').toLowerCase() === 'confirmed').length;
terms.length < 3 ? say('WARN', `only ${terms.length} term(s); add the words your first task uses`) : say('PASS', `${terms.length} terms`);
const today = Date.now();
const stale = terms.filter((t) => (t.status || '').toLowerCase() === 'confirmed' && (!/^\d{4}-\d{2}-\d{2}$/.test(t.checked || '') || today - Date.parse(t.checked) > 90 * 864e5));
stale.length ? say('WARN', `${stale.length} confirmed term(s) not checked in 90 days or with no checked date: ${stale.map((t) => t.term).join(', ')}`) : say('PASS', 'no stale confirmed terms');
say(conf ? 'PASS' : 'WARN', `${conf} of ${terms.length} terms confirmed by their owner`);

console.log('\nHOOKS');
let settings = {};
try { settings = JSON.parse(rd('.claude/settings.json')); say('PASS', '.claude/settings.json is valid'); } catch { say('FAIL', '.claude/settings.json is missing or not valid JSON'); }
// Each hook must be registered as a real command for the right event, with a matcher that Claude Code
// (which reads it as a regular expression over tool names) would actually match for every tool it must cover.
const MCP = 'mcp__crm__update_record';
const MCP_NAMES = [MCP, 'mcp__claude_ai_HubSpot__manage_crm_objects', 'mcp__plugin_sales_slack__send_message'];
const EXPECT = [
  ['SessionStart', 'session-start.mjs', null], ['UserPromptSubmit', 'prompt-meaning.mjs', null], ['SubagentStart', 'subagent-start.mjs', null],
  ['PreToolUse', 'guard.mjs', ['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Bash']], ['PreToolUse', 'system-guard.mjs', MCP_NAMES],
  ['PostToolUse', 'injection-watch.mjs', ['Read', 'WebFetch', ...MCP_NAMES]], ['PostToolUse', 'action-log.mjs', MCP_NAMES], ['PostToolUseFailure', 'action-log.mjs', MCP_NAMES],
  ['PostToolUse', 'session-track.mjs', ['Write', 'Edit', 'MultiEdit', 'NotebookEdit']], ['SessionEnd', 'session-end.mjs', null],
];
const matches = (matcher, tool) => { if (!matcher || matcher === '*') return true; try { return new RegExp(`^(?:${matcher})$`).test(tool); } catch { return false; } };
const realCommand = (h, file) => h && h.type === 'command' && new RegExp(`^node\\s+"?\\$CLAUDE_PROJECT_DIR/\\.claude/hooks/${file.replace('.', '\\.')}"?\\s*$`).test(String(h.command || '').trim());
for (const [f, where] of [['settings.json', 'project'], ['settings.local.json', 'local']]) {
  let st = {}; try { st = JSON.parse(rd(`.claude/${f}`) || '{}'); } catch {}
  if (st.disableAllHooks) say('FAIL', `${where} settings (.claude/${f}) set "disableAllHooks": no foundation hook runs`);
}
try { const u = JSON.parse(fs.readFileSync(path.join(process.env.HOME || '', '.claude/settings.json'), 'utf8')); if (u.disableAllHooks) say('FAIL', 'your user settings (~/.claude/settings.json) set "disableAllHooks": no foundation hook runs'); } catch {}
for (const [ev, file, needs] of EXPECT) {
  if (!fs.existsSync(path.join(dir, file))) { say('FAIL', `${ev} -> ${file}: file is missing`); continue; }
  const groups = (settings.hooks?.[ev] || []).filter((g) => (g.hooks || []).some((h) => realCommand(h, file)));
  if (!groups.length) { say('FAIL', `${ev} -> ${file} is not registered as a command that runs it`); continue; }
  const missing = (needs || []).filter((tool) => !groups.some((g) => matches(g.matcher, tool)));
  missing.length ? say('FAIL', `${ev} -> ${file} is registered, but its matcher does not match ${missing.join(', ')}: it will not fire for those`) : say('PASS', `${ev} -> ${file}`);
}
const perms = settings.permissions || {};
const denies = (perms.deny || []).join(' ');
['Read(./.env)', 'Bash(rm *)'].every((r) => denies.includes(r)) ? say('PASS', 'Claude Code deny rules for secrets and deletes are present') : say('WARN', 'Claude Code deny rules for secrets and deletes are missing from settings.json (the second layer)');
{
  // The effective sandbox: local settings override the project's.
  let localSt = {}; try { localSt = JSON.parse(rd('.claude/settings.local.json') || '{}'); } catch {}
  const enabled = localSt.sandbox?.enabled ?? settings.sandbox?.enabled;
  const denyWrite = [...(settings.sandbox?.filesystem?.denyWrite || []), ...(localSt.sandbox?.filesystem?.denyWrite || [])].join(' ');
  if (localSt.sandbox?.enabled === false) say('FAIL', 'the Bash sandbox is turned off in .claude/settings.local.json, so shell writes to the trust files are not blocked on this computer');
  else if (!enabled) say('WARN', 'the Bash sandbox is off in settings.json (macOS, Linux, WSL2)');
  else {
    const need = ['4-trust/system-access.md', '4-trust/decisions.md', '4-trust/actions.md', '.claude/settings.json', '.claude/hooks'];
    const miss = need.filter((n) => !denyWrite.includes(n));
    miss.length ? say('FAIL', `Bash sandbox is on, but it does not block shell writes to: ${miss.join(', ')}`) : say('PASS', 'Bash sandbox is on and blocks shell writes to the trust files, settings and hooks');
  }
}
const QUICK = process.argv.includes('--quick');
const t = QUICK ? { status: 0 } : spawnSync('node', [path.join(dir, 'test.mjs')], { encoding: 'utf8' });
if (QUICK) console.log('NOTE  --quick: hook tests and plugin checks skipped');
else t.status === 0 ? say('PASS', 'hook tests: all pass') : say('FAIL', `hook tests failed:\n${t.stdout.split(/\r?\n/).filter((l) => l.startsWith('FAIL')).join('\n')}`);

console.log('\nSURFACES (skills reach Chat, Cowork and Code through the plugin)');
let plugin = null;
try { plugin = JSON.parse(rd('.claude-plugin/plugin.json')); } catch {}
if (!plugin) say('FAIL', '.claude-plugin/plugin.json is missing or not valid JSON');
else {
  plugin.name === 'client-foundation' ? say('WARN', 'plugin is still named "client-foundation": rename it to <company>-foundation in plugin.json and marketplace.json') : say('PASS', `plugin "${plugin.name}"`);
  JSON.stringify(plugin).includes('"hooks"') ? say('FAIL', 'plugin.json declares hooks: they would run twice in Claude Code. Keep hooks in .claude/settings.json only.') : say('PASS', 'plugin carries skills only (no double hooks)');
}
let skillDirs = [];
try { skillDirs = fs.readdirSync(path.join(root, '3-intelligence/skills'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch {}
for (const n of skillDirs) {
  const md = rd(`3-intelligence/skills/${n}/SKILL.md`);
  if (!md) say('FAIL', `skill ${n}/ has no SKILL.md`);
  else if (!/^---\r?\n[\s\S]*?description:\s*\S[\s\S]*?\r?\n---/.test(md)) say('FAIL', `skill ${n}: SKILL.md needs a header on line 1 with a description`);
  else say('PASS', `skill ${n}`);
}
// The plugin is only needed for Cowork, and `claude plugin` reaches the network (a sandbox reports that), so it runs only with --plugins.
const PLUGINS = process.argv.includes('--plugins');
const pl = QUICK || !PLUGINS ? { error: null, stdout: '[]', quick: true } : spawnSync('claude', ['plugin', 'list', '--json'], { encoding: 'utf8', timeout: 60000 });
let shared = null;
try { shared = JSON.parse(pl.stdout).find((p) => /^foundation@/.test(p.id)); } catch {}
if (pl.quick) {}
else if (pl.error) say('WARN', 'could not list plugins (Claude Code not on PATH)');
else if (!shared && fs.existsSync(path.join(root, '.claude/skills/setup-foundation/SKILL.md'))) say('PASS', 'shared skills travel with this folder (.claude/skills); the foundation plugin is only needed for Cowork');
else if (!shared) say('WARN', 'the shared "foundation" plugin is not installed in Claude Code: add the kit repo as a marketplace and install it (setup Step 10). If you installed it on claude.ai, it arrives at the next session start.');
else say(shared.enabled ? 'PASS' : 'WARN', `shared foundation plugin ${shared.version}${shared.enabled ? '' : ' is installed but disabled'}`);
const v = QUICK || !PLUGINS ? { quick: true } : spawnSync('claude', ['plugin', 'validate', '.'], { cwd: root, encoding: 'utf8', timeout: 60000 });
if (v.quick) {}
else if (v.error) say('WARN', 'could not run "claude plugin validate" (Claude Code not on PATH)');
else v.status === 0 ? say('PASS', 'claude plugin validate passed') : say('FAIL', `claude plugin validate failed:\n${(v.stdout + v.stderr).split(/\r?\n/).filter((l) => /✘|error/i.test(l)).join('\n')}`);
console.log('NOTE  Kit version: ' + ((rd('.claude/KIT_VERSION') || 'unknown').trim()) + '. Upgrade with: node <kit repo>/kit/.claude/install.mjs <this folder> --upgrade');
console.log('NOTE  Hooks (meaning, guard, change log) run in Claude Code. In Cowork, project hooks are not documented; do not rely on them. In Chat, hooks never run: the use-the-foundation skill carries the rules there.');
console.log('NOTE  Chat reads ontology.md only if it is attached or the claude.ai Project syncs this repo from GitHub (manual "Sync now").');

console.log('\nSAFETY');
/(^|\n)\.env/.test(rd('.gitignore') || '') ? say('PASS', '.gitignore blocks .env files') : say('FAIL', '.gitignore does not block .env files');
const secrets = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  if (e.name === 'node_modules' || e.name === '.git') continue;
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p);
  else if (/^\.env(\.|$)|\.pem$|\.key$|credentials.*\.json$/i.test(e.name)) secrets.push(path.relative(root, p));
} };
walk(root);
secrets.length ? say('FAIL', `possible secrets in the folder: ${secrets.join(', ')}`) : say('PASS', 'no secret files found');

if (process.argv.includes('--evals')) {
  console.log('\nEVALS (one model call per case; nothing is changed or sent)');
  if (!evalCases.length) say('WARN', 'no eval cases to run');
  for (const { s, c, inp, e } of evalCases) {
    const prompt = `Use the ${s} skill on the input below. This is a test: do not change any file or any outside system, and do not read live data. Reply with the finished result only.\n\n--- INPUT ---\n${inp}`;
    const r = spawnSync('claude', ['-p', prompt, '--setting-sources', 'project,local', '--plugin-dir', root, '--strict-mcp-config', '--disallowedTools', 'Write Edit MultiEdit Bash NotebookEdit WebFetch'], { cwd: root, encoding: 'utf8', timeout: 300000, input: '' });
    if (r.error) { say('FAIL', `eval ${s}/${c}: could not start claude: ${r.error.message}`); continue; }
    if (r.status !== 0 || !String(r.stdout || '').trim()) { say('FAIL', `eval ${s}/${c}: the model run failed (exit ${r.status}${String(r.stdout || '').trim() ? '' : ', no output'}); not scored`); continue; }
    const sc = scoreEval(r.stdout, e);
    sc.passed ? say('PASS', `eval ${s}/${c}: all ${sc.results.length} checks pass`) : say('FAIL', `eval ${s}/${c}: ${sc.results.filter((x) => !x.pass).map((x) => `${x.kind} "${x.item}"`).join('; ')}`);
    if (sc.human.length) console.log(`NOTE  eval ${s}/${c}: a person checks: ${sc.human.join('; ')}`);
    try {
      const st = path.join(root, '.claude/state'); fs.mkdirSync(st, { recursive: true });
      const cur = path.join(st, `eval-${s}-${c}.md`), prev = path.join(st, `eval-${s}-${c}.previous.md`);
      if (fs.existsSync(cur)) fs.renameSync(cur, prev);
      fs.writeFileSync(cur, r.stdout);
      if (fs.existsSync(prev)) console.log(`NOTE  eval ${s}/${c}: previous answer kept in .claude/state/eval-${s}-${c}.previous.md to compare`);
    } catch {}
  }
  console.log('NOTE  Last answers are saved in .claude/state/eval-*.md for a person to read.');
}

if (process.argv.includes('--load') || process.argv.includes('--live')) {
  // What a new session loads before anyone types. No model call: /context is read locally.
  console.log('\nSTARTUP LOAD (what a new session loads before anyone types)');
  const LIMIT_FOLDER = 6000, LIMIT_MESSAGES = 3000, LIMIT_TOTAL = 25000;
  const r = spawnSync('claude', ['-p', '/context', '--setting-sources', 'project,local'], { cwd: root, encoding: 'utf8', timeout: 120000, input: '' });
  const u = r.error || r.status !== 0 ? null : parseContextUsage(r.stdout, fs.realpathSync(root));
  if (!u || u.total === null) say('FAIL', `could not read the startup load (${r.error ? r.error.message : `exit ${r.status}`}): the load is unknown, not small`);
  else {
    const k = (n) => `${(n / 1000).toFixed(1)}k`;
    u.folder <= LIMIT_FOLDER ? say('PASS', `this folder's instruction files load ${k(u.folder)} tokens (limit ${k(LIMIT_FOLDER)})`) : say('FAIL', `this folder's instruction files load ${k(u.folder)} tokens, over the ${k(LIMIT_FOLDER)} limit: move detail out of CLAUDE.md into the layer files`);
    u.messages === null ? say('WARN', 'the briefing size could not be read') : u.messages <= LIMIT_MESSAGES ? say('PASS', `the session briefing and first messages are ${k(u.messages)} tokens (limit ${k(LIMIT_MESSAGES)})`) : say('FAIL', `the session briefing and first messages are ${k(u.messages)} tokens, over the ${k(LIMIT_MESSAGES)} limit`);
    const outside = u.files.filter((f) => !f.inFolder);
    if (outside.length) console.log(`NOTE  Also loaded from outside this folder (this computer's own settings): ${outside.map((f) => `${f.path} ${k(f.tokens || 0)}`).join(', ')}`);
    u.total <= LIMIT_TOTAL ? say('PASS', `total at startup ${k(u.total)} tokens (limit ${k(LIMIT_TOTAL)})`) : say('WARN', `total at startup ${k(u.total)} tokens, over ${k(LIMIT_TOTAL)}. Most of it can come from this computer's tools and connected apps, not the foundation: see /context`);
  }
}

if (process.argv.includes('--live')) {
  console.log('\nLIVE (real Claude Code session)');
  const probe = terms[0]?.keys?.[1] || terms[0]?.keys?.[0];
  if (!probe) say('WARN', 'no ontology term to probe with');
  else {
    const r = spawnSync('claude', ['-p', `Without using tools, quote any lines in your context that start with "FOUNDATION ORIENTATION" or "MEANING", then quote the line in your context that starts with "# CLAUDE.md:", or say NO CLAUDE.MD. Prompt word: ${probe}`, '--setting-sources', 'project,local'], { cwd: root, encoding: 'utf8', timeout: 180000, input: '' });
    if (r.error) say('FAIL', `could not start claude: ${r.error.message}`);
    else {
      /FOUNDATION ORIENTATION/.test(r.stdout) ? say('PASS', 'SessionStart context reached Claude') : say('FAIL', 'SessionStart context did not reach Claude');
      /MEANING/.test(r.stdout) ? say('PASS', `meaning for "${probe}" reached Claude`) : say('FAIL', `meaning for "${probe}" did not reach Claude`);
      /CLAUDE\.md: .*foundation/i.test(r.stdout) ? say('PASS', 'the foundation rules (CLAUDE.md) reached Claude') : say('FAIL', 'CLAUDE.md did not reach Claude. Claude Code does not read it in some temporary folders: move the foundation to a normal folder.');
    }
  }
}

console.log(`\n${counts.PASS} pass, ${counts.WARN} warn, ${counts.FAIL} fail`);
console.log(counts.FAIL ? 'NOT READY: fix the FAIL lines first.' : counts.WARN ? 'WORKING, with gaps: the WARN lines are next.' : 'READY.');
process.exit(counts.FAIL ? 1 : 0);
