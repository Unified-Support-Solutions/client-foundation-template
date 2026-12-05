// Build the input for a dream: what people typed and what Claude replied in this folder's recent
// Claude Code sessions, with personal details redacted. Writes .claude/state/dream-input.md (local).
//   node .claude/hooks/dream-data.mjs            sessions since the last dream (or the last 7 days)
//   node .claude/hooks/dream-data.mjs --days 14
// Prints a JSON summary. Reads transcripts from ~/.claude/projects/<this folder's path, non-letters as ->,
// or from DREAM_TRANSCRIPTS_DIR when set (tests).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.CLAUDE_PROJECT_DIR || path.resolve(dir, '../..');
const STATE = path.join(root, '.claude/state');
const MAX_SESSIONS = Number(process.env.DREAM_MAX_SESSIONS) || 20, MAX_PER_SESSION = 20000, MAX_TOTAL = 80000;
// Sessions the foundation runs by itself are not evidence of how people work: skip them.
const SKIP_MARKERS = ['FOUNDATION-DREAM-RUN', 'This is a test: do not change any file', 'Without using tools, quote any lines in your context'];

// Every state file goes through here: no link anywhere on the path below the project, and the real
// path inside the project. Throws instead of writing somewhere else.
export function statePath(r, name) {
  const rel = path.join('.claude', 'state', name);
  let p = r;
  for (const part of rel.split(path.sep)) {
    p = path.join(p, part);
    let st; try { st = fs.lstatSync(p); } catch { break; }
    if (st.isSymbolicLink()) throw new Error(`refused: ${path.join('.claude', 'state')} path contains a link (${path.relative(r, p)})`);
  }
  const rootReal = fs.realpathSync(r);
  let q = path.join(r, rel); const tail = [];
  while (!fs.existsSync(q)) { tail.unshift(path.basename(q)); q = path.dirname(q); }
  const real = path.join(fs.realpathSync(q), ...tail);
  if (!real.startsWith(rootReal + path.sep)) throw new Error('refused: .claude/state resolves outside the project');
  return path.join(r, rel);
}
export function writeState(r, name, content, { exclusive = false } = {}) {
  const p = statePath(r, name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  statePath(r, name);
  const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | (exclusive ? fs.constants.O_EXCL : fs.constants.O_TRUNC) | (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(p, flags, 0o600); fs.writeSync(fd, content); fs.closeSync(fd);
  return p;
}

export function transcriptsDir(r = root) {
  return process.env.DREAM_TRANSCRIPTS_DIR || path.join(os.homedir(), '.claude/projects', path.resolve(r).replace(/[^A-Za-z0-9]/g, '-'));
}

// Best-effort scrub, used on the dream's input and again on its output. It catches common forms; it
// cannot catch everything, which is why proposals stay local by default and regulated clients do not dream.
export function redact(text) {
  // Calendar dates and times (2026-12-04, 14:30) are kept: they are not personal, and the dream header needs them.
  const kept = [];
  const held = String(text).replace(/\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?Z?)?\b|\b\d{1,2}:\d{2}\b/g, (m) => { kept.push(m); return `\u0000${kept.length - 1}\u0000`; });
  return held
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, '[email]')
    .replace(/https?:\/\/\S+|www\.\S+/g, '[link]')
    .replace(/\b(pass(word|wd|code|phrase)?|pwd|pin|secret|token|api[ _-]?key|access[ _-]?key)\b\s*(is|[:=])\s*\S+/giu, '[secret]')
    .replace(/\b\p{Nd}{1,5}\s+(?:[\p{L}]+\s){0,3}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|way|court|ct|place|pl|square|sq|terrace|close|crescent|rua|calle|strasse|straße)\b\.?/giu, '[address]')
    .replace(/\+?\p{Nd}[\p{Nd}\s().\/-]{6,}\p{Nd}/gu, (m) => ((m.match(/\p{Nd}/gu) || []).length >= 7 ? '[number]' : m))
    .replace(/\p{Nd}{4,}/gu, '[number]')
    .replace(/\b(?=[\p{L}\p{Nd}-]*\p{Nd})(?=[\p{L}\p{Nd}-]*\p{L})[\p{L}\p{Nd}][\p{L}\p{Nd}-]{5,}\b/gu, (m) => (/^\p{L}+$/u.test(m) ? m : '[id]'))
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}

// Health and medical content: any sentence that mentions one of these is removed whole.
export const HEALTH = /\b(diagnos\w*|diabet\w*|asthma\w*|cancer|tumou?r|hiv|aids|pregnan\w*|depress\w*|anxiety|bipolar|schizo\w*|dementia|alzheimer\w*|chemo\w*|surgery|surgical|medication|medicine|prescri\w*|patient|disease|disorder|syndrome|therapy|mental health|blood pressure|insulin|allerg\w*|symptom\w*|treatment|hospital\w*|clinic\w*|illness|injur\w*|condition|\w+formin|\w+statin|\w+pril|\w+olol|\w+azole|\w+cillin|\w+mab|\d+\s?mg\b)/i;
export function dropHealthSentences(text) {
  let n = 0;
  const out = String(text).split(/(?<=[.!?\n])/).map((s) => (HEALTH.test(s) ? (n++, '[health detail removed]' + (s.endsWith('\n') ? '\n' : ' ')) : s)).join('');
  return { text: out, removed: n };
}

// Names to keep out: capitalised two-word names (Unicode letters: José Silva) found in the given texts,
// except team members. Both parts are returned.
export function personNames(text, team = []) {
  const keep = new Set(team.flatMap((n) => [n.toLowerCase(), ...n.toLowerCase().split(/\s+/)]));
  const STARTERS = new Set(['step', 'part', 'rule', 'layer', 'task', 'hi', 'hello', 'thanks', 'thank', 'dear', 'note', 'table', 'section', 'example', 'test', 'run', 'keep', 'stage', 'version', 'phase', 'round', 'question', 'answer', 'yes', 'no', 'ok', 'okay', 'great', 'good', 'next', 'then', 'now', 'also']);
  const COMMON = new Set(['the', 'this', 'that', 'active', 'customer', 'customers', 'friday', 'monday', 'tuesday', 'wednesday', 'thursday', 'saturday', 'sunday', 'claude', 'code', 'person', 'session', 'weekly', 'renewal', 'account', 'crm', 'data', 'identity', 'context', 'value', 'model', 'trust', 'interface', 'intelligence', 'customer value', 'proposals', 'dream', 'left', 'kind', 'change', 'why', 'quote', 'owner', 'for', 'your', 'foundation', 'team', 'head', 'success', 'lead', 'ops', 'revops', 'sales', 'marketing', 'update', 'client', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']);
  const out = new Set();
  for (const m of String(text).matchAll(/(?<![\p{L}])(\p{Lu}[\p{Ll}'’-]+)\s+(\p{Lu}[\p{Ll}'’-]+)(?![\p{L}])/gu)) {
    const [, a, b] = m;
    // Skip the pair if either word is common, a sentence starter, or part of a team member's name.
    if ([a, b].some((w) => COMMON.has(w.toLowerCase()) || STARTERS.has(w.toLowerCase()) || keep.has(w.toLowerCase()))) continue;
    out.add(a); out.add(b);
  }
  return [...out];
}
export function dropNames(text, names) {
  let n = 0, out = String(text);
  for (const name of names) {
    const re = new RegExp(`(?<![\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'gu');
    out = out.replace(re, () => (n++, '[name]'));
  }
  return { text: out, removed: n };
}
// The full scrub, used on the input and the output.
export function scrub(text, names) {
  const h = dropHealthSentences(redact(text));
  const nm = dropNames(h.text, names);
  return { text: nm.text, removed: h.removed + nm.removed + ((nm.text.match(/\[(email|link|secret|address|number|id)\]/g) || []).length) };
}

export function extractSession(file) {
  const turns = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    if (d.type !== 'user' && d.type !== 'assistant') continue;
    const c = d.message?.content;
    let text = '';
    if (typeof c === 'string') text = c;
    else if (Array.isArray(c)) text = c.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    text = text.trim();
    // Not conversation: slash-command wrappers, reminders, and skill or file text the app loaded (isMeta).
    if (!text || d.isMeta || /^<(command|local-command|system-reminder)/.test(text) || /^Base directory for this skill:/.test(text)) continue;
    turns.push({ who: d.type === 'user' ? 'Person' : 'Claude', text });
  }
  return turns;
}

// done: { "<file>": { size, consumed, length } }. A session is read again when it grew, or when a long
// session was only partly read last time: the next run continues where the last one stopped.
export function buildInput({ since = 0, done = {}, transcripts = transcriptsDir(), names = [] } = {}) {
  let files = [];
  try {
    files = fs.readdirSync(transcripts).filter((f) => f.endsWith('.jsonl'))
      .map((f) => { const st = fs.statSync(path.join(transcripts, f)); return { f: path.join(transcripts, f), name: f, m: st.mtimeMs, size: st.size }; })
      .filter((x) => {
        const d = done[x.name]; if (typeof d === 'number') return d !== x.size;          // older checkpoint format
        if (!d) return x.m > since;
        return d.size !== x.size || d.consumed < d.length;
      }).sort((a, b) => b.m - a.m);
  } catch {}
  const used = [], skipped = [], processed = {};
  let total = 0, out = '';
  for (const { f, name, m, size } of files) {
    if (used.length >= MAX_SESSIONS || total >= MAX_TOTAL) { skipped.push({ file: name, why: 'cap (read next time)' }); continue; }
    const turns = extractSession(f);
    if (!turns.length) { skipped.push({ file: name, why: 'empty' }); processed[name] = { size, consumed: 0, length: 0 }; continue; }
    if (SKIP_MARKERS.some((mk) => turns.some((t) => t.who === 'Person' && t.text.includes(mk)))) { skipped.push({ file: name, why: 'foundation run' }); processed[name] = { size, consumed: 0, length: 0 }; continue; }
    const full = turns.map((t) => `${t.who}: ${t.text}`).join('\n');   // original text: offsets stay stable
    const prev = done[name]; const start = prev && typeof prev === 'object' && prev.size <= size && prev.consumed < full.length ? prev.consumed : 0;
    const room = Math.min(MAX_PER_SESSION, MAX_TOTAL - total);
    const raw = full.slice(start, start + room);
    const consumed = start + raw.length;
    const body = scrub(raw, names).text;   // only the selected part is scrubbed
    total += raw.length;
    used.push({ file: name, date: new Date(m).toISOString().slice(0, 10), chars: body.length, part: consumed < full.length ? `${start}-${consumed} of ${full.length}` : (start ? `${start}-end` : 'whole') });
    processed[name] = { size, consumed, length: full.length };
    out += `\n\n## Session ${used.length} (${used.at(-1).date}${start || consumed < full.length ? `, part ${used.at(-1).part}` : ''})\n${body}`;
  }
  return { used, skipped, total, text: out, processed };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const run = process.env.DREAM_RUN_ID || 'manual';
  const i = process.argv.indexOf('--days');
  let done = {};
  try { statePath(root, 'x'); } catch (e) { console.error(e.message); process.exit(1); }
  try { done = JSON.parse(fs.readFileSync(path.join(STATE, 'dream-read.json'), 'utf8')); } catch {}
  // The history boundary is saved on the first run and kept: sessions older than it are never read,
  // unless --all asks for a backfill.
  let boundary = null; try { boundary = JSON.parse(fs.readFileSync(path.join(STATE, 'dream-boundary.json'), 'utf8')).since; } catch {}
  // First run: an older install continues from its last dream; a new one looks back 14 days, not all history.
  if (boundary === null) { try { boundary = JSON.parse(fs.readFileSync(path.join(STATE, 'dream-last.json'), 'utf8')).ran; } catch { boundary = Date.now() - 14 * 864e5; } }
  let since = boundary;
  if (i > 0) since = Math.max(boundary, Date.now() - (Number(process.argv[i + 1]) || 7) * 864e5);
  if (process.argv.includes('--all')) { done = {}; since = 0; boundary = 0; }
  if (!process.argv.includes('--dry-run-only')) writeState(root, 'dream-boundary.json', JSON.stringify({ since: boundary }));
  // Names to keep out come from the transcripts and from the foundation's own files (minus the team).
  let team = [];
  try { team = fs.readdirSync(path.join(root, '3-intelligence/people')).map((f) => f.replace(/\.md$/, '').split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')); } catch {}
  // The team in CLAUDE.md (the "Who we are" section) and the person in CLAUDE.local.md are team too.
  for (const f of ['CLAUDE.md', 'FOUNDATION.md']) { try { const t = fs.readFileSync(path.join(root, f), 'utf8'); const sec = (t.split(/^## /m).find((x) => /^Who we are/i.test(x)) || ''); for (const m of sec.matchAll(/(\p{Lu}[\p{Ll}'’-]+(?:\s+\p{Lu}[\p{Ll}'’-]+)+)/gu)) team.push(m[1]); } catch {} }
  try { const m = fs.readFileSync(path.join(root, 'CLAUDE.local.md'), 'utf8').match(/I am ([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+)*)/u); if (m) team.push(m[1]); } catch {}
  let corpus = '';
  const walk = (d, depth = 0) => { if (depth > 4) return; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; const q = path.join(d, e.name); if (e.isDirectory()) walk(q, depth + 1); else if (/\.(md|json|csv|txt)$/.test(e.name) && corpus.length < 2e6) corpus += '\n' + fs.readFileSync(q, 'utf8'); } } catch {} };
  walk(root);
  try { for (const f of fs.readdirSync(transcriptsDir()).filter((x) => x.endsWith('.jsonl'))) corpus += '\n' + extractSession(path.join(transcriptsDir(), f)).map((t) => t.text).join('\n'); } catch {}
  const names = personNames(corpus, team);
  const r = buildInput({ since, done, names });
  const header = `# Dream input\nSessions: ${r.used.length}. Only what people typed and Claude replied; tool output removed; personal details scrubbed (best effort).\n`;
  try {
    if (r.used.length) writeState(root, `dream-input-${run}.md`, header + r.text + '\n');
    writeState(root, `dream-pending-${run}.json`, JSON.stringify(r.processed));
    writeState(root, `dream-names-${run}.json`, JSON.stringify(names));
  } catch (e) { console.error(e.message); process.exit(1); }
  process.stdout.write(JSON.stringify({ transcripts: transcriptsDir(), sessions: r.used, skipped: r.skipped, characters: r.total, input: r.used.length ? `.claude/state/dream-input-${run}.md` : null }, null, 2) + '\n');
}
