// PreToolUse: Layer 4 Safety. A guardrail against common mistakes, not a security boundary.
// Trust files are protected for shell commands by the sandbox (sandbox.filesystem.denyWrite), not by
// these patterns. Deletes inside the folder are caught only in common forms; git history is the net.
// Original note:
// Claude Code's own permission rules (settings.json) and its Bash sandbox are the stronger layer,
// and git history is the safety net.
//  - blocks saving secrets (by real path, after resolving symlinks and Windows separators)
//  - blocks deleting files (after splitting a command into its parts)
//  - asks the person before Claude changes a trust file or the foundation's settings
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readStdin, parseEntries, valueProblems, stageOf, decideAsk } from './lib.mjs';

const { tool_name = '', tool_input = {}, permission_mode = '' } = readStdin();
const block = (why) => { process.stderr.write(`Blocked by 4-trust guard: ${why}`); process.exit(2); };
const ask = (why) => { const d = decideAsk(why, permission_mode); process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: d.decision, permissionDecisionReason: d.reason } })); process.exit(0); };

const norm = (p) => String(p || '').replace(/\\/g, '/');
const isSecretPath = (p) => {
  const n = norm(p); const base = n.split('/').pop().toLowerCase();
  return /^\.env(\..*)?$/.test(base) || /\.env$/.test(base) || /\.(pem|key|p12|pfx)$/.test(base) || /^secrets?(\..*)?$/.test(base) || /credentials.*\.json$/.test(base);
};
const real = (p) => { try { return fs.realpathSync(path.resolve(ROOT, norm(p))); } catch { return null; } };
const secret = (p) => isSecretPath(p) || (real(p) && isSecretPath(real(p)));
const TRUST = ['4-trust/value.md', '4-trust/system-access.md', '4-trust/decisions.md', '4-trust/actions.md', '4-trust/read-operations.md', '4-trust/dreaming.md', '.claude/settings.json', '.claude/settings.local.json'];
const trustFile = (p) => { const n = norm(p); const r = real(p); return TRUST.some((t) => n === t || n.endsWith('/' + t) || (r && norm(r).endsWith('/' + t))); };

// The value file: Claude adds and advances entries; only a person confirms; nothing is deleted.
const isValueFile = (p) => { const n = norm(p); const r = real(p); return n === '4-trust/value.md' || n.endsWith('/4-trust/value.md') || (r && norm(r).endsWith('/4-trust/value.md')); };
const applyEdit = (text, e) => {
  const o = e.old_string ?? '', n = e.new_string ?? '';
  if (!o) return text === '' ? n : null;
  if (!text.includes(o)) return null;
  return e.replace_all ? text.split(o).join(n) : text.replace(o, () => n);
};
function checkValueFile(p) {
  let cur = ''; try { cur = fs.readFileSync(path.resolve(ROOT, norm(p)), 'utf8'); } catch {}
  let next = null;
  if (tool_name === 'Write') next = String(tool_input.content ?? '');
  else if (tool_name === 'Edit') next = applyEdit(cur, tool_input);
  else if (tool_name === 'MultiEdit') next = (tool_input.edits || []).reduce((t, e) => (t === null ? null : applyEdit(t, e)), cur);
  else ask('This changes 4-trust/value.md. Approve only if the change is right.');
  if (next === null) process.exit(0);   // the edit cannot apply; the tool reports that itself
  const before = parseEntries(cur), after = parseEntries(next);
  const kept = new Set(after.map((e) => e.name));
  const gone = before.filter((e) => !kept.has(e.name)).map((e) => `"${e.name}"`);
  if (gone.length) block(`entries in 4-trust/value.md are never deleted or renamed (${gone.join(', ')}). Add a dated line under "notes" instead.`);
  const problems = valueProblems(after);
  if (problems.length) block(problems.join(' '));
  const was = Object.fromEntries(before.map((e) => [e.name, e]));
  const personOnly = after.filter((e) => ['confirmed', 'settled'].includes(stageOf(e)) && (!was[e.name] || stageOf(was[e.name]) !== stageOf(e) || JSON.stringify(was[e.name].fields) !== JSON.stringify(e.fields)));
  if (personOnly.length) ask(`This records ${personOnly.map((e) => `"${e.name}" as ${stageOf(e)}`).join(', ')}. Only a person records this, from the receiver's own words. Approve only if the quoted words are the receiver's and the source is right.`);
  process.exit(0);
}

if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool_name)) {
  const p = tool_input.file_path || tool_input.notebook_path || '';
  if (secret(p)) block('secrets and .env files must not be stored in this foundation.');
  if (isValueFile(p)) checkValueFile(p);
  if (trustFile(p)) ask(`This changes ${norm(p)}, a trust file. Approve only if you want this change to your rules or records.`);
  process.exit(0);
}
if (tool_name !== 'Bash' && tool_name !== 'PowerShell') process.exit(0);

// The command itself, without the text of here-documents (<<EOF ... EOF): text being written is data,
// so a note that mentions a delete is not a delete.
const stripHeredocs = (c) => { const lines = String(c).split('\n'); const out = []; let end = null;
  for (const l of lines) { if (end) { if (l.trim() === end) end = null; continue; } out.push(l); const m = l.match(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/); if (m) end = m[2]; }
  return out.join('\n'); };
const cmd = stripHeredocs(tool_input.command || '');
// Split into parts at new lines, ;, &&, ||, |, and inside $( ) and backticks.
const parts = cmd.replace(/\$\(|`/g, '\n').split(/\n|;|&&|\|\||\|/).map((s) => s.trim()).filter(Boolean);
const DELETERS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'srm', 'trash', 'del', 'erase', 'rd', 'remove-item', 'ri', 'clear-content']);
const INTERP = /^(python[0-9.]*|node|perl|ruby|php|deno|bun|osascript|pwsh|powershell)$/;
const DELETE_API = /os\.(remove|unlink|rmdir)|shutil\.rmtree|\.unlink\(|unlinkSync|rmSync|rmdirSync|fs\.rm\b|File\.delete|FileUtils\.rm|Remove-Item|\bunlink\b|pathlib.*unlink/i;
// A script one-liner (python -c, node -e…) that deletes: check the whole command, since the script
// itself may contain ; or quotes.
const firstWord = (p) => (p.split(/\s+/).map((w) => w.replace(/['"\\]/g, '')).find((w) => w && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w) && w !== 'sudo') || '').split('/').pop().toLowerCase();
if (parts.some((p) => INTERP.test(firstWord(p))) && DELETE_API.test(cmd)) block(`deleting files through a script is not allowed (matched "${cmd.match(DELETE_API)[0]}"). Move the file to _inbox/ and tell the user.`);
for (const part of parts) {
  const words = part.split(/\s+/).map((w) => w.replace(/['"\\]/g, ''));
  let i = 0;
  while (i < words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]) || ['sudo', 'command', 'exec', 'nohup', 'time', 'env', 'nice', 'xargs', 'builtin'].includes(words[i]) || /^-/.test(words[i]))) i++;
  const first = (words[i] || '').split('/').pop().toLowerCase();
  if (DELETERS.has(first)) block(`deleting is not allowed (matched the command "${first}"). Move the file to _inbox/ and tell the user.`);
  if (first === 'git' && /^(rm|clean)$/.test(words[i + 1] || '')) block(`deleting is not allowed (matched "git ${words[i + 1]}"). Move the file to _inbox/ and tell the user.`);
  if (first === 'find' && /\s-(delete|exec\s+(\S*\/)?rm|execdir\s+(\S*\/)?rm|ok\s+(\S*\/)?rm)\b/.test(' ' + part)) block('deleting is not allowed (matched find with -delete or rm). Move the file to _inbox/ and tell the user.');
  // Writing secrets or trust files from the shell.
  const targets = [...part.matchAll(/>>?\s*("[^"]+"|'[^']+'|[^\s;&|]+)/g)].map((m) => m[1].replace(/^["']|["']$/g, ''));
  if (/^(set-content|add-content|out-file|copy-item|move-item|new-item)$/.test(first)) { const pi = words.findIndex((w) => /^-(path|literalpath|destination|filepath)$/i.test(w)); targets.push(pi >= 0 ? words[pi + 1] : words[i + 1]); }
  if (first === 'tee' || first === 'cp' || first === 'mv' || first === 'install' || first === 'ln') targets.push(words[words.length - 1]);
  if (first === 'sed' && words.includes('-i')) targets.push(words[words.length - 1]);
  for (const t of targets) {
    if (secret(t)) block('do not write secrets or .env files here.');
    if (trustFile(t)) block(`${norm(t)} is a trust file. Change it with the Edit tool, which shows the change and asks the person; shell writes to trust files are refused (the sandbox blocks them too).`);
  }
}
process.exit(0);
