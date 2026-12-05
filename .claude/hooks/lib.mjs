// Shared helpers for the foundation hooks. No dependencies.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch { return ''; } };

export function readStdin() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

export function emit(event, text) {
  if (!text) return;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } }));
}

// Parse 2-customer-value-model/ontology.md: "## Term" then "- label: value" lines.
export function loadOntology() {
  const terms = [];
  let cur = null;
  for (const line of rd('2-customer-value-model/ontology.md').split(/\r?\n/)) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { cur = { term: h[1] }; terms.push(cur); continue; }
    const f = cur && line.match(/^-\s*(says|means|kind|values|not|lives in|owner|related|status|checked|source):\s*(.*)$/i);
    if (f) cur[f[1].toLowerCase()] = f[2].trim();
  }
  for (const t of terms) {
    t.keys = [t.term, ...(t.says || '').split(',')].map((s) => s.trim()).filter(Boolean)
      .map((k) => (isAcronym(k) ? k : k.toLowerCase()))
      .filter((k) => isAcronym(k) || k.length >= 3);
  }
  return terms;
}

const isAcronym = (k) => /^[A-Z0-9&]{2,5}$/.test(k);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whole-word match, optional s/es plural. Acronyms match case exactly.
// Longest key wins; a match inside a longer match is dropped; then cap.
export function matchTerms(prompt, terms, max = 6) {
  const text = String(prompt);
  const lower = text.toLowerCase();
  const spans = [];
  for (const t of terms) {
    for (const k of t.keys) {
      const ac = isAcronym(k);
      const re = new RegExp(`(^|[^A-Za-z0-9])(${esc(k)}(?:s|es)?)(?=[^A-Za-z0-9]|$)`, ac ? 'g' : 'gi');
      for (const m of (ac ? text : lower).matchAll(re)) { const start = m.index + m[1].length; spans.push({ t, start, end: start + m[2].length }); }
    }
  }
  // A span is dropped only when a longer span covers it; a term counts if any of its spans survive.
  const kept = spans.filter((s) => !spans.some((o) => o !== s && o.start <= s.start && o.end >= s.end && (o.end - o.start) > (s.end - s.start)));
  const seen = new Set(), out = [];
  for (const s of kept.sort((x, y) => (y.end - y.start) - (x.end - x.start))) if (!seen.has(s.t)) { seen.add(s.t); out.push(s.t); }
  return out.slice(0, max);
}

export function describe(t) {
  const st = (t.status || '').toLowerCase();
  const flag = st === 'confirmed' ? '' : st === 'retired' ? ' [RETIRED: do not use; see means]' : ' [TO CONFIRM: ask the owner, do not treat as fact]';
  return [`- ${t.term}${flag}: ${t.means || '(no definition yet)'}`,
    t.kind ? `  kind: ${t.kind}` : '',
    t.values ? `  values: ${t.values}` : '',
    t.not ? `  not: ${t.not}` : '',
    t['lives in'] ? `  lives in: ${t['lives in']} (first wins)` : '',
    t.owner ? `  owner: ${t.owner}` : '',
    t.related ? `  related: ${t.related}` : ''].filter(Boolean).join('\n');
}

// Lint the ontology: duplicate keys fail; unknown labels, missing means and wrapped lines warn.
export function lintOntology(src) {
  const errors = [], warnings = [];
  const seen = new Map();
  for (const t of loadOntology()) {
    if (!t.means) warnings.push(`"${t.term}" has no means`);
    for (const k of t.keys) {
      if (seen.has(k) && seen.get(k) !== t.term) errors.push(`"${k}" is in both "${seen.get(k)}" and "${t.term}"`);
      seen.set(k, t.term);
    }
  }
  let inTerm = false;
  for (const line of (src ?? rd('2-customer-value-model/ontology.md')).split(/\r?\n/)) {
    if (/^##\s/.test(line)) { inTerm = true; continue; }
    if (!inTerm || !line.trim()) continue;
    const lab = line.match(/^-\s*([^:]+):/);
    if (!lab) warnings.push(`line outside a label (wrapped?): "${line.trim().slice(0, 50)}"`);
    else if (!/^(says|means|kind|values|not|lives in|owner|related|status|checked|source)$/i.test(lab[1].trim())) warnings.push(`unknown label "${lab[1].trim()}"`);
  }
  return { errors, warnings };
}

export function skillsIndex() {
  const dir = path.join(ROOT, '3-intelligence/skills');
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch {}
  return names.map((n) => {
    const md = (() => { try { return fs.readFileSync(path.join(dir, n, 'SKILL.md'), 'utf8'); } catch { return ''; } })();
    const d = (md.match(/^description:\s*(.+)$/m) || [])[1];
    return md ? `- ${n}${d ? '' : ' (no description)'}` : `- ${n} (no SKILL.md)`;
  });
}

export function changeLogTail(n = 5) {
  return rd('4-trust/change-log.md').split(/\r?\n/).filter((l) => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l)).slice(-n);
}

export function toConfirmCount() {
  let n = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) n += (fs.readFileSync(p, 'utf8').match(/\[TO CONFIRM\]|^- status:\s*to-confirm\s*$/gm) || []).length;
    }
  };
  try { walk(ROOT); } catch {}
  return n;
}

// Session stamps: SessionStart records when a session began; SessionEnd reads it back.
// Stamps live in their own folder so the 7-day cleanup can never touch other saved state
// (the dream checkpoint, working notes, eval answers, logs).
const STAMPS = () => path.join(ROOT, '.claude/state/sessions');
export function stampSession(id) {
  if (!id) return;
  try {
    fs.mkdirSync(STAMPS(), { recursive: true });
    for (const f of fs.readdirSync(STAMPS())) {
      const p = path.join(STAMPS(), f);
      if (f.endsWith('.json') && Date.now() - fs.statSync(p).mtimeMs > 7 * 864e5) fs.unlinkSync(p);
    }
  } catch {}
  // Keep the first start time if this session was already stamped (compaction or resume).
  try { const p = path.join(STAMPS(), `${id}.json`); if (!fs.existsSync(p)) fs.writeFileSync(p, JSON.stringify({ started: Date.now(), files: listFiles() })); } catch {}
}
export function readStamp(id) {
  try { return JSON.parse(fs.readFileSync(path.join(STAMPS(), `${id}.json`), 'utf8')).started; } catch { return null; }
}
export function readStampFiles(id) {
  try { return JSON.parse(fs.readFileSync(path.join(STAMPS(), `${id}.json`), 'utf8')).files || null; } catch { return null; }
}
export function clearStamp(id) { for (const ext of ['.json', '.touched']) { try { fs.unlinkSync(path.join(STAMPS(), `${id}${ext}`)); } catch {} } }
export function readTouched(id) { try { return [...new Set(fs.readFileSync(path.join(STAMPS(), `${id}.touched`), 'utf8').split(/\r?\n/).filter(Boolean))]; } catch { return []; } }

// Files in the foundation (forward slashes on every system), skipping dot folders and node_modules.
export function listFiles() {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else out.push(path.relative(ROOT, p).split(path.sep).join('/'));
    }
  };
  try { walk(ROOT); } catch {}
  return out;
}
// Configuration the change log should also watch, although it lives in a dot folder.
export function configFiles() {
  const out = [];
  for (const f of ['.claude/settings.json', '.claude/settings.local.json', '.claude/install.mjs']) if (fs.existsSync(path.join(ROOT, f))) out.push(f);
  try { for (const f of fs.readdirSync(path.join(ROOT, '.claude/hooks'))) out.push(`.claude/hooks/${f}`); } catch {}
  return out;
}
// Files changed since a time (forward slashes), excluding the change log itself. Takes one inventory.
export function changedSince(ms, inventory = [...listFiles(), ...configFiles()]) {
  return inventory.filter((f) => { try { return fs.statSync(path.join(ROOT, f)).mtimeMs > ms; } catch { return false; } }).filter((f) => f !== '4-trust/change-log.md');
}

export function appendChangeLog(what, who) {
  const p = path.join(ROOT, '4-trust/change-log.md');
  const date = new Date().toISOString().slice(0, 10);
  try { fs.appendFileSync(p, `| ${date} | ${what.replace(/[|\r\n]/g, ' ')} | ${String(who).replace(/[|\r\n]/g, ' ')} |\n`); } catch (e) { process.stderr.write(`could not write the change log: ${e.message}\n`); }
}

// Evals: each task skill can hold evals/<case>/input.md and evals/<case>/expected.md.
// expected.md is written by the task's owner, never by Claude, so Claude does not mark its own work.
// Sections: "## Must include", "## Must not include", "## Must flag" (scored by plain text match),
// "## A person checks" (listed for a human, not scored). A line "written by: <name>" is required.
export function parseExpected(md) {
  const out = { writtenBy: (md.match(/^written by:\s*(.+)$/im) || [])[1]?.trim() || '', include: [], exclude: [], flag: [], human: [] };
  let cur = null;
  for (const line of md.split(/\r?\n/)) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) {
      const t = h[1].toLowerCase();
      cur = t.startsWith('must include') ? 'include' : t.startsWith('must not include') ? 'exclude' : t.startsWith('must flag') ? 'flag' : t.startsWith('a person checks') ? 'human' : null;
      continue;
    }
    const item = line.match(/^\s*[-*]\s+(.+?)\s*$/);
    if (cur && item) out[cur].push(item[1]);
  }
  return out;
}

export function scoreEval(output, expected) {
  const text = String(output).toLowerCase();
  const results = [];
  for (const x of expected.include) results.push({ kind: 'must include', item: x, pass: text.includes(x.toLowerCase()) });
  for (const x of expected.exclude) results.push({ kind: 'must not include', item: x, pass: !text.includes(x.toLowerCase()) });
  for (const x of expected.flag) results.push({ kind: 'must flag', item: x, pass: text.includes(x.toLowerCase()) });
  return { results, passed: results.every((r) => r.pass), human: expected.human };
}

// "Does this connected-app action change something?" Only operations on a known read list for THAT
// connector are reads: the kit's verified list plus the company's own (4-trust/read-operations.md, as
// "connector: operation"). Everything else counts as a change and asks. Any operation/action/mode
// parameter, at any depth of the input, must also be a read verb.
const READ_VERBS = /^(get|list|search|read|query|fetch|find|describe|view|show|lookup|count)$/i;
export const connectorOf = (server) => String(server).toLowerCase().replace(/^claude_ai_/, '').replace(/^plugin_[a-z0-9-]+_/, '');
export function knownReads() {
  const map = new Map();
  const add = (c, op) => { c = connectorOf(String(c).trim()); op = String(op).toLowerCase().trim(); if (!c || !op) return; if (!map.has(c)) map.set(c, new Set()); map.get(c).add(op); };
  try { for (const [c, ops] of Object.entries(JSON.parse(fs.readFileSync(new URL('./read-operations.json', import.meta.url), 'utf8')).reads || {})) for (const op of ops) add(c, op); } catch {}
  for (const line of rd('4-trust/read-operations.md').split(/\r?\n/)) { const m = line.match(/^\s*-?\s*`?([a-z0-9_.-]+)\s*:\s*([a-z0-9_]+)`?\s*$/i); if (m) add(m[1], m[2]); }
  return map;
}
function nestedOps(v, depth = 0, out = []) {
  if (!v || typeof v !== 'object' || depth > 4) return out;
  for (const [k, x] of Object.entries(v)) {
    if (['operation', 'action', 'mode', 'op', 'method', 'verb'].includes(k) && typeof x === 'string') out.push(x.trim());
    else if (x && typeof x === 'object') nestedOps(x, depth + 1, out);
  }
  return out;
}
export function isConnectorWrite(tool, input = {}, server = '') {
  const t = String(tool).toLowerCase();
  const ops = knownReads().get(connectorOf(server));
  if (!ops || !ops.has(t)) return true;
  return nestedOps(input).some((v) => v && !READ_VERBS.test(v));
}

// Entries in 2-customer-value-model/intentions.md and 4-trust/value.md: "## Name" headings, each followed
// by "- key: value" lines and indented "  - YYYY-MM-DD: note" lines. Text inside code blocks is not read.
export const VALUE_STAGES = ['expected', 'witnessed', 'shown', 'confirmed', 'settled'];
export function parseEntries(text) {
  const out = []; let cur = null, fence = false;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { cur = { name: h[1], fields: {}, notes: [] }; out.push(cur); continue; }
    if (!cur) continue;
    const n = line.match(/^\s{2,}-\s*(\d{4}-\d{2}-\d{2}.*)$/);
    if (n) { cur.notes.push(n[1].trim()); continue; }
    const f = line.match(/^-\s*([a-z][a-z ]*?)\s*:\s*(.*)$/i);
    if (f) cur.fields[f[1].toLowerCase().trim()] = f[2].trim();
  }
  return out;
}
export const stageOf = (e) => String(e.fields.stage || '').toLowerCase().replace(/[`*]/g, '').trim();
// The rules every entry in 4-trust/value.md must meet. Returns plain-language problems (empty when fine).
export function valueProblems(entries) {
  const out = [];
  for (const e of entries) {
    const st = stageOf(e);
    if (!VALUE_STAGES.includes(st)) { out.push(`"${e.name}" has no known stage (expected, witnessed, shown, confirmed or settled).`); continue; }
    if (!e.fields.for) out.push(`"${e.name}" does not say who it is for.`);
    const at = VALUE_STAGES.indexOf(st);
    if (at >= 1 && !e.fields.evidence) out.push(`"${e.name}" is at ${st} but does not say where it happened (evidence).`);
    if (at >= 3) {
      const w = e.fields['their words'] || '';
      if (!/["\u201c][^"\u201d]{3,}["\u201d]/.test(w) || !/\([^)]{3,}\)/.test(w)) out.push(`"${e.name}" is at ${st}, so "their words" must quote the receiver exactly, with the source in brackets.`);
    }
  }
  return out;
}

// Read the output of `claude -p "/context"`: the total, what this folder's own instruction files add
// (memory files inside the folder), and the messages (the session briefing among them). Tokens as numbers.
export function parseContextUsage(text, root) {
  const num = (v) => { const m = String(v || '').trim().match(/^([\d.]+)\s*([km])?/i); if (!m) return null; return Math.round(Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1000 : 1e6) : 1)); };
  const total = num((String(text).match(/\*\*Tokens:\*\*\s*([\d.]+[km]?)/i) || [])[1]);
  const messages = num((String(text).match(/^\|\s*Messages\s*\|\s*([\d.]+[km]?)/im) || [])[1]);
  const rootN = String(root).replace(/\\/g, '/').replace(/\/$/, '');
  const files = [];
  for (const m of String(text).matchAll(/^\|\s*(Project|Local|User|Managed)\s*\|\s*([^|]+?)\s*\|\s*~?([\d.]+[km]?)\s*\|/gim)) {
    const p = m[2].replace(/\\/g, '/');
    files.push({ type: m[1], path: p, tokens: num(m[3]), inFolder: p === rootN || p.startsWith(rootN + '/') });
  }
  const folder = files.filter((f) => f.inFolder).reduce((a, f) => a + (f.tokens || 0), 0);
  return { total, messages, folder, files };
}

// In these permission modes nobody is shown an "ask": the app answers it (auto mode's reviewer) or skips
// it. A change that needs a person is refused there instead, with the way to get a person.
export const NO_PERSON_MODES = new Set(['auto', 'bypassPermissions', 'dontAsk']);
export function decideAsk(reason, mode) {
  if (NO_PERSON_MODES.has(String(mode || ''))) return { decision: 'deny', reason: `${reason} This session is in "${mode}" permission mode, where nobody is asked, so the change was not made. To make it, switch to the default mode (the mode picker, or Shift+Tab in the terminal) and try again, so a person approves it.` };
  return { decision: 'ask', reason };
}
