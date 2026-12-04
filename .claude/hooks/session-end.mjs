// SessionEnd: record what this session changed in 4-trust/change-log.md (Layer 4, Observability).
// The session is over, so this hook cannot talk to Claude. It only writes the record.
import { execSync } from 'node:child_process';
import { readStdin, readStamp, readStampFiles, readTouched, clearStamp, changedSince, listFiles, configFiles, appendChangeLog } from './lib.mjs';

const { session_id = '', reason = '' } = readStdin();
const started = readStamp(session_id);
if (started) {
  // Files this session edited through Claude's file tools are known exactly; others (shell writes) are
  // found by time and may include another session's work if two ran at once.
  const inventory = [...listFiles(), ...configFiles()];
  const now = new Set(inventory);
  const touched = readTouched(session_id).filter((f) => f !== '4-trust/change-log.md');
  const byTime = changedSince(started, inventory).filter((f) => !touched.includes(f)).map((f) => `${f} (by time)`);
  const files = [...touched, ...byTime];
  const before = readStampFiles(session_id);
  const deleted = before ? before.filter((f) => !now.has(f)) : [];
  if (deleted.length) files.push(...deleted.map((f) => `${f} (deleted)`));
  if (files.length) {
    const list = files.length > 8 ? `${files.slice(0, 8).join(', ')} and ${files.length - 8} more` : files.join(', ');
    let person = process.env.USER || 'unknown';
    try { person = execSync('git config user.name', { encoding: 'utf8', timeout: 2000 }).trim() || person; } catch {}
    appendChangeLog(`Session changed ${files.length} file(s): ${list}`, `${person} with Claude (session ${session_id.slice(0, 8)}, ${reason || 'ended'})`);
  }
  clearStamp(session_id);
}
