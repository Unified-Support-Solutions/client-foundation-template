// PostToolUse for Write/Edit/MultiEdit/NotebookEdit: record each file this session changes, as it
// happens, so the change log names the right session even when two sessions run at once.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readStdin } from './lib.mjs';

const { session_id = '', tool_input = {} } = readStdin();
const p = tool_input.file_path || tool_input.notebook_path;
if (!session_id || !p) process.exit(0);
const rel = path.relative(ROOT, path.resolve(ROOT, p)).split(path.sep).join('/');
if (rel.startsWith('..')) process.exit(0);
try {
  const f = path.join(ROOT, '.claude/state/sessions', `${session_id}.touched`);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, rel + '\n');
} catch {}
