// PreToolUse for connected apps (mcp__*): Layer 4 Governance and Safety.
// Reads 4-trust/system-access.md. Reads pass. A change is denied, asked, or allowed per the table.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readStdin, isConnectorWrite, decideAsk } from './lib.mjs';

const { tool_name = '', tool_input = {}, permission_mode = '' } = readStdin();
const m = tool_name.match(/^mcp__(.+?)__(.+)$/);
if (!m) process.exit(0);
const server = m[1].toLowerCase();
const tool = m[2].toLowerCase();

const isWrite = isConnectorWrite(tool, tool_input, m[1]);

let rows = [];
try {
  rows = fs.readFileSync(path.join(ROOT, '4-trust/system-access.md'), 'utf8').split(/\r?\n/)
    .filter((l) => /^\|/.test(l) && !/^\|\s*(System|---)/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
} catch {}
// Exact match on the connector name, after removing the prefixes Claude adds (claude_ai_, plugin_<name>_).
const bare = server.replace(/^claude_ai_/, '').replace(/^plugin_[a-z0-9-]+_/, '');
const key = (c) => String(c || '').toLowerCase().replace(/`/g, '').trim();
const row = rows.find((r) => r[1] && (key(r[1]) === server || key(r[1]) === bare));
const readRule = row ? key(row[2]) : 'yes';
const rule = row ? key(row[3]) : 'ask';
const who = row ? `${row[0]} (approver: ${row[4] || 'not named'})` : `"${m[1]}", which is not listed in 4-trust/system-access.md`;

const out = (decision, reason) => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }));
  process.exit(0);
};
// "Read: no" denies any read, and any operation whose name reads like one even if it is not on a known list.
if (readRule.startsWith('no') && (!isWrite || /^(get|search|list|read|fetch|query|find|lookup|describe|view|show|retrieve|export|download)(_|$)/.test(tool)))
  out('deny', `4-trust/system-access.md says Claude may not read ${who}.`);
if (!isWrite) process.exit(0);
if (rule.startsWith('yes')) process.exit(0);
if (rule.startsWith('no')) out('deny', `4-trust/system-access.md says Claude may not change ${who}. Ask the approver to make the change, or to change the rule and record it in 4-trust/decisions.md.`);
{ const d = decideAsk(`This changes ${who}. Confirm only if the approver agreed.`, permission_mode); out(d.decision, d.reason); }
