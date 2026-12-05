// The foundation's dream: reads recent sessions, compares them with the files, and proposes improvements.
// It never changes the foundation; the weekly review decides. The model runs with read tools only; this
// script scrubs its reply (best effort) and saves it, by default locally in .claude/state/dreams/.
// Settings: 4-trust/dreaming.md (on/off, regulated data, where proposals go). Every run checks them first.
//   node .claude/hooks/dream.mjs              run now (no cost when there are no new sessions)
//   node .claude/hooks/dream.mjs --dry-run    build the input only; no model call
//   node .claude/hooks/dream.mjs --schedule   run nightly at 02:00 on this computer
//   node .claude/hooks/dream.mjs --unschedule turn the schedule off, and remember that
//   node .claude/hooks/dream.mjs --status
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = fs.realpathSync(process.env.CLAUDE_PROJECT_DIR || path.resolve(dir, '../..'));
process.env.CLAUDE_PROJECT_DIR = root;
const STATE = path.join(root, '.claude/state');
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const now = new Date();
const today = now.toISOString().slice(0, 10);
const runId = `${now.toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${process.pid}-${crypto.randomBytes(2).toString('hex')}`;
const id = crypto.createHash('sha1').update(root).digest('hex').slice(0, 8);
const LABEL = `com.foundation.dream.${id}`;
const plist = path.join(os.homedir(), 'Library/LaunchAgents', `${LABEL}.plist`);
const OFF = path.join(STATE, 'dream-off.json');
const which = (b) => { const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [b], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim().split(/\r?\n/)[0] : null; };
const log = (what) => { try { fs.appendFileSync(path.join(root, '4-trust/change-log.md'), `| ${today} | ${what.replace(/[|\r\n]/g, ' ')} | dream (automatic) |\n`); } catch (e) { process.stderr.write(`could not write the change log: ${e.message}\n`); } };
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const sq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

// Settings from 4-trust/dreaming.md. Fail closed: dreaming runs only with an explicit "Dreaming: on" and
// either an explicit "Regulated data: no" or a named approval ("Regulated approved by: <name>").
function settings() {
  const s = { dreaming: 'off', regulated: 'unknown', proposals: 'local', approved: '' };
  try {
    for (const line of fs.readFileSync(path.join(root, '4-trust/dreaming.md'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*-\s*(Dreaming|Regulated data|Proposals)\s*:\s*`?([a-z]+)`?/i);
      if (m) s[{ dreaming: 'dreaming', 'regulated data': 'regulated', proposals: 'proposals' }[m[1].toLowerCase()]] = m[2].toLowerCase();
      const a = line.match(/^\s*-\s*Regulated approved by\s*:\s*(.+?)\s*$/i); if (a && !/^\[?(none|-|)\]?$/i.test(a[1])) s.approved = a[1];
    }
  } catch { s.dreaming = 'off'; }
  s.allowed = s.dreaming === 'on' && (s.regulated === 'no' || (s.regulated === 'yes' && !!s.approved));
  return s;
}

function scheduled() {
  if (process.platform === 'darwin') return spawnSync('launchctl', ['print', `gui/${process.getuid()}/${LABEL}`], { encoding: 'utf8' }).status === 0;
  if (process.platform === 'win32') return spawnSync('schtasks', ['/Query', '/TN', LABEL], { encoding: 'utf8' }).status === 0;
  const r = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  return r.status === 0 && (r.stdout || '').includes(LABEL);
}

function jobText() {
  const node = process.execPath, claude = which('claude'), script = path.join(dir, 'dream.mjs');
  const PATH = [path.dirname(node), claude && path.dirname(claude), '/usr/local/bin', '/usr/bin', '/bin'].filter(Boolean).join(':');
  for (const v of [root, node, script, PATH]) if (/[\r\n]/.test(v)) throw new Error('a folder or program path contains a line break; dreaming cannot be scheduled safely for this folder');
  const cronEsc = (s) => s.replace(/%/g, '\\%');   // % ends the command in a crontab line
  return {
    plist: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n  <key>Label</key><string>${xml(LABEL)}</string>\n  <key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(script)}</string></array>\n  <key>WorkingDirectory</key><string>${xml(root)}</string>\n  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(PATH)}</string></dict>\n  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>0</integer></dict>\n  <key>StandardOutPath</key><string>${xml(path.join(STATE, 'dream.out.log'))}</string>\n  <key>StandardErrorPath</key><string>${xml(path.join(STATE, 'dream.err.log'))}</string>\n</dict></plist>\n`,
    cron: `0 2 * * * cd ${cronEsc(sq(root))} && PATH=${cronEsc(sq(PATH))} ${cronEsc(sq(node))} ${cronEsc(sq(script))} # ${LABEL}`,
  };
}

if (has('--print-schedule')) {
  try { console.log(JSON.stringify(jobText())); } catch (e) { console.error(e.message); process.exit(1); }
  process.exit(0);
}

if (has('--status')) {
  let last = null; try { last = JSON.parse(fs.readFileSync(path.join(STATE, 'dream-last.json'), 'utf8')); } catch {}
  const sch = scheduled();
  // Inside Claude Code's sandbox, launchctl cannot see the user's jobs: a plist in place then means "cannot tell", not "off".
  const unreadable = !sch && process.platform === 'darwin' && fs.existsSync(plist) && spawnSync('launchctl', ['list'], { encoding: 'utf8' }).stdout.trim() === '';
  console.log(JSON.stringify({ settings: settings(), scheduled: sch, scheduler_unreadable: unreadable, schedule_file: process.platform === 'darwin' ? fs.existsSync(plist) : undefined, turned_off: fs.existsSync(OFF), last_run: last ? new Date(last.ran).toISOString() : null, last_output: last?.output || null }, null, 2));
  process.exit(0);
}

if (has('--schedule') || has('--unschedule')) {
  fs.mkdirSync(STATE, { recursive: true });
  const st = settings();
  if (has('--schedule') && !st.allowed) { console.log(`Dreaming is off in 4-trust/dreaming.md${st.regulated === 'yes' ? ' (regulated data)' : ''}; not scheduled.`); process.exit(0); }
  if (has('--schedule') && has('--if-not-off') && (fs.existsSync(OFF) || scheduled())) { console.log(fs.existsSync(OFF) ? 'Dreaming was turned off for this folder; left off.' : 'Dreaming is already scheduled.'); process.exit(0); }
  let job; try { if (has('--schedule')) job = jobText(); } catch (e) { console.error(e.message); process.exit(1); }
  let ok = true, msg = '';
  if (process.platform === 'darwin') {
    const uid = process.getuid();
    if (scheduled()) { const r = spawnSync('launchctl', ['bootout', `gui/${uid}/${LABEL}`], { encoding: 'utf8' }); if (r.status !== 0) { ok = false; msg = r.stderr; } }
    if (has('--unschedule')) { try { fs.unlinkSync(plist); } catch (e) { if (e.code !== 'ENOENT') { ok = false; msg = e.message; } } }
    else if (ok) {
      try { fs.mkdirSync(path.dirname(plist), { recursive: true }); fs.writeFileSync(plist, job.plist); }
      catch (e) { if (e.code === 'EPERM' || e.code === 'EACCES') { console.error(`Could not write the schedule (${e.code}): Claude Code's sandbox does not allow writing to ~/Library/LaunchAgents. Run this one command outside the sandbox, in Terminal:\n  cd "${root}" && node .claude/hooks/dream.mjs --schedule`); process.exit(3); } throw e; }
      const r = spawnSync('launchctl', ['bootstrap', `gui/${uid}`, plist], { encoding: 'utf8' }); ok = r.status === 0; msg = r.stderr;
    }
  } else if (process.platform === 'win32') {
    const r = has('--unschedule') ? (scheduled() ? spawnSync('schtasks', ['/Delete', '/TN', LABEL, '/F'], { encoding: 'utf8' }) : { status: 0 })
      : spawnSync('schtasks', ['/Create', '/TN', LABEL, '/SC', 'DAILY', '/ST', '02:00', '/TR', `"${process.execPath}" "${path.join(dir, 'dream.mjs')}"`, '/F'], { encoding: 'utf8' });
    ok = r.status === 0; msg = r.stderr || '';
  } else {
    const r = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
    const none = r.status !== 0 && /no crontab/i.test(r.stderr || '');
    if (r.status !== 0 && !none) { console.error(`Could not read the crontab, so it was not changed: ${(r.stderr || '').trim()}`); process.exit(1); }
    const cur = (none ? '' : r.stdout || '').split('\n').filter((l) => l && !l.includes(LABEL));
    if (!has('--unschedule')) cur.push(job.cron);
    const w = spawnSync('crontab', ['-'], { input: cur.join('\n') + '\n', encoding: 'utf8' }); ok = w.status === 0; msg = w.stderr;
  }
  if (has('--unschedule')) {
    fs.writeFileSync(OFF, JSON.stringify({ off_since: now.toISOString() }));   // every run checks this too
    if (!ok || scheduled()) { console.error(`The schedule could not be removed (${String(msg).trim() || 'still listed'}). Dreaming is marked off, so a run that still starts will stop at once.`); process.exit(1); }
    console.log('Dreaming turned off for this folder. Install and upgrade will leave it off.'); process.exit(0);
  }
  try { fs.unlinkSync(OFF); } catch {}
  if (!ok || !scheduled()) { console.error(`Could not schedule dreaming: ${String(msg).trim() || 'the scheduler did not confirm the job'}`); process.exit(1); }
  console.log(`Dreaming scheduled nightly at 02:00 (${LABEL}).`);
  process.exit(0);
}

// Every run, scheduled or by hand, checks the settings and the off switch first.
const st = settings();
if (!st.allowed || fs.existsSync(OFF)) { console.log(`Dreaming is off for this folder (${fs.existsSync(OFF) ? 'turned off' : st.regulated === 'yes' && st.dreaming === 'on' ? 'regulated data without a named approval in 4-trust/dreaming.md' : st.regulated === 'unknown' && st.dreaming === 'on' ? '4-trust/dreaming.md does not say whether the data is regulated' : '4-trust/dreaming.md'}). Nothing to do.`); process.exit(0); }

// Containment first: nothing is written until .claude/state is a real folder inside the project.
const { statePath, writeState } = await import('./dream-data.mjs');
try { statePath(root, 'x'); } catch (e) { console.error(e.message); process.exit(1); }
fs.mkdirSync(STATE, { recursive: true });
// One run at a time. The lock is created exclusively with the process ID already in it (write to a
// temporary file, then link it into place, which fails if a lock exists). A lock that is empty or under
// a minute old counts as a run starting. A stale lock is reclaimed by renaming it away first, so only
// one of several reclaimers can win.
const LOCK = statePath(root, 'dream.lock');
const takeLock = () => {
  const tmp = statePath(root, `dream.lock.${process.pid}`);
  try { fs.writeFileSync(tmp, String(process.pid), { flag: 'wx' }); fs.linkSync(tmp, LOCK); return true; } catch { return false; } finally { try { fs.unlinkSync(tmp); } catch {} }
};
if (!takeLock()) {
  let pid = 0, age = 0; try { pid = Number(fs.readFileSync(LOCK, 'utf8')); age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch {}
  let alive = false; try { if (pid) { process.kill(pid, 0); alive = true; } } catch {}
  if (alive || !pid || age < 60000) { console.log(`Another dream is running or starting. Not starting a second one.`); process.exit(0); }
  const aside = statePath(root, `dream.lock.stale.${process.pid}`);
  try { fs.renameSync(LOCK, aside); } catch { console.log('Another run is reclaiming the lock. Not starting a second one.'); process.exit(0); }
  // If what was moved aside is not the stale lock that was checked, another run took the lock in between: put it back.
  if (fs.readFileSync(aside, 'utf8') !== String(pid)) { try { fs.linkSync(aside, LOCK); } catch {} fs.unlinkSync(aside); console.log('Another dream started at the same moment. Not starting a second one.'); process.exit(0); }
  fs.unlinkSync(aside);
  if (!takeLock()) { console.log('Another dream started at the same moment. Not starting a second one.'); process.exit(0); }
}
const perRun = (name) => path.join(STATE, `dream-${name}-${runId}`);
const cleanup = () => { for (const f of ['input', 'pending', 'names']) for (const ext of ['.md', '.json']) { try { fs.unlinkSync(perRun(f) + ext); } catch {} } try { if (fs.readFileSync(LOCK, 'utf8') === String(process.pid)) fs.unlinkSync(LOCK); } catch {} };
process.on('exit', cleanup);

// Build the input for this run only.
const d = spawnSync(process.execPath, [path.join(dir, 'dream-data.mjs'), ...(args.includes('--days') ? ['--days', args[args.indexOf('--days') + 1]] : []), ...(has('--all') ? ['--all'] : [])], { encoding: 'utf8', env: { ...process.env, DREAM_RUN_ID: runId } });
let info; try { info = JSON.parse(d.stdout); } catch { console.error('dream-data failed:', (d.stderr || '').slice(0, 300)); process.exit(1); }
if (!info.sessions.length) { console.log('No new sessions since the last dream. Nothing to do (no cost).'); process.exit(0); }
if (has('--dry-run')) { console.log(JSON.stringify(info, null, 2)); process.exit(0); }

// The model gets read tools only and no connected apps; its reply is the proposals file.
const prompt = fs.readFileSync(path.join(dir, 'dream-prompt.md'), 'utf8') + `\n\nToday is ${today}. Sessions in the input: ${info.sessions.length}. The input file for this run is .claude/state/${path.basename(perRun('input'))}.md (read it instead of .claude/state/dream-input.md).\n`;
const claude = which('claude') || 'claude';
// DREAM_FAKE_REPLY (tests only) stands in for the model's reply, so the writer can be tested at no cost.
const r = process.env.DREAM_FAKE_REPLY !== undefined ? { status: 0, stdout: process.env.DREAM_FAKE_REPLY } : spawnSync(claude, ['-p', prompt, '--setting-sources', 'project,local', '--tools', 'Read', 'Glob', 'Grep', '--strict-mcp-config'], { cwd: root, encoding: 'utf8', timeout: 900000, input: '', maxBuffer: 20 * 1024 * 1024 });
let body = String(r.stdout || '').trim();
const start = body.indexOf('# Dream');
if (r.status !== 0 || start < 0) {
  console.error(`The dream did not produce a proposals file (exit ${r.status}, ${body.length} characters of output; output not kept).`);
  log(`Dream failed: no proposals (${info.sessions.length} session(s) read; output not kept)`);
  process.exit(1);
}
body = body.slice(start);

// Scrub again before saving (best effort): the same scrub as the input, with names from this run.
const { scrub } = await import('./dream-data.mjs');
let names = []; try { names = JSON.parse(fs.readFileSync(perRun('names') + '.json', 'utf8')); } catch {}
const sc = scrub(body, names);
let clean = sc.text;
if (sc.removed) clean += `\n\n_Removed before saving: ${sc.removed} personal detail(s) (best effort; review before sharing)._\n`;

// Save: local by default; the folder must be a real folder inside the project; the file is new (never
// overwritten, never through a link).
const outDirRel = st.proposals === 'repo' ? '_inbox/dreams' : '.claude/state/dreams';
const outDir = path.join(root, outDirRel);
for (let p = root, parts = outDirRel.split('/'), i = 0; i < parts.length; i++) {
  p = path.join(p, parts[i]);
  try { if (fs.lstatSync(p).isSymbolicLink()) { console.error(`${outDirRel} contains a link; proposals not saved.`); process.exit(1); } } catch { break; }
}
fs.mkdirSync(outDir, { recursive: true });
const real = fs.realpathSync(outDir);
if (!real.startsWith(root + path.sep)) { console.error(`${outDirRel} resolves outside the project; proposals not saved.`); process.exit(1); }
const rel = `${outDirRel}/${today}-${runId.slice(8, 14)}-${runId.slice(-4)}.md`;
// Local mode: the file must really be ignored by git (and nothing there already tracked) before saving.
if (st.proposals !== 'repo' && spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: root, encoding: 'utf8' }).stdout.trim() === 'true') {
  const ignored = spawnSync('git', ['check-ignore', '-q', '--no-index', rel], { cwd: root }).status === 0;
  const tracked = spawnSync('git', ['ls-files', outDirRel], { cwd: root, encoding: 'utf8' }).stdout.trim();
  if (!ignored || tracked) { console.error(`${outDirRel} is ${!ignored ? 'not ignored by git (check .gitignore for a "!" rule)' : 'partly tracked by git'}; proposals not saved, so they cannot reach the repo by accident.`); log('Dream: proposals not saved because their folder is not ignored by git'); process.exit(1); }
}
try { const fd = fs.openSync(path.join(root, rel), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW || 0), 0o600); fs.writeSync(fd, clean + '\n'); fs.closeSync(fd); }
catch (e) { console.error(`Could not create ${rel}: ${e.code || e.message}. Proposals not saved.`); process.exit(1); }
const proposals = (clean.match(/^###\s+\d+\./gm) || []).length;
// Mark only what this run actually read.
let done = {}; try { done = JSON.parse(fs.readFileSync(path.join(STATE, 'dream-read.json'), 'utf8')); } catch {}
try { Object.assign(done, JSON.parse(fs.readFileSync(perRun('pending') + '.json', 'utf8'))); } catch {}
writeState(root, 'dream-read.json', JSON.stringify(done));
writeState(root, 'dream-last.json', JSON.stringify({ ran: Date.now(), output: rel, sessions: info.sessions.length, proposals, removed: sc.removed }));
log(`Dream: ${info.sessions.length} session(s) read, ${proposals} proposal(s) saved ${st.proposals === 'repo' ? 'to the repo' : 'locally'} (${rel}). Nothing changed; the weekly review decides`);
console.log(`Dream done: ${proposals} proposal(s) in ${rel}${sc.removed ? ` (${sc.removed} personal detail(s) removed)` : ''}`);
