// Install the five-layer foundation into a folder without overwriting anything.
//
//   node .claude/install.mjs <target-folder>           preview: shows what would happen, changes nothing
//   node .claude/install.mjs <target-folder> --apply   install
//   node <new kit>/.claude/install.mjs <client-folder> --upgrade [--apply]
//        upgrade an installed foundation: replaces only the kit's own tools (hooks, check, tests,
//        installer, KIT_VERSION), adds new hooks to settings, adds missing template files, and
//        lists new CLAUDE.md rules for a person to add. The client's content is never changed.
//   Dreaming is turned on at install and upgrade (a nightly run at 02:00 on this computer); add
//   --no-dream to skip it. Turn it off later with: node .claude/hooks/dream.mjs --unschedule
//
// Rules:
// - A file that already exists in the target is kept. The foundation's copy is skipped.
// - .claude/settings.json: the foundation's hooks are added; existing hooks and settings stay.
// - .gitignore and .gitattributes: missing lines are added at the end; existing lines stay.
// - CLAUDE.md: if one exists, the foundation's version is saved as FOUNDATION.md and the
//   existing CLAUDE.md gets one line, "@FOUNDATION.md", which makes Claude Code load it.
// - .claude-plugin/: if the target already has plugin files, they are kept; merge by hand.
// Nothing is ever deleted.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const upgrade = args.includes('--upgrade');
const noDream = args.includes('--no-dream');
const regulated = args.includes('--regulated');
const KNOWN_HASHES = path.join('.claude', 'kit-known-hashes.json');   // the kit's release record: always replaced, never the client's
const TOOL = (rel) => rel.startsWith(path.join('.claude', 'hooks') + path.sep) || rel.startsWith(path.join('.claude', 'skills') + path.sep) || rel === path.join('.claude', 'install.mjs') || rel === path.join('.claude', 'KIT_VERSION') || rel === KNOWN_HASHES;
const targetArg = args.find((a) => !a.startsWith('--'));
if (!targetArg) {
  console.log('Usage: node .claude/install.mjs <target-folder> [--apply]');
  process.exit(1);
}
const dst = path.resolve(targetArg);
if (dst === src) { console.log('The target is the foundation itself. Nothing to install.'); process.exit(0); }
if (dst.startsWith(src + path.sep)) { console.log('The target is inside the foundation. Choose a folder outside it.'); process.exit(1); }

const SKIP = (rel) => rel === '.git' || rel.startsWith('.git' + path.sep) || rel.startsWith(path.join('.claude', 'state')) ||
  rel.includes('node_modules') || rel === 'CLAUDE.local.md' || rel === '.DS_Store';
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    const rel = path.relative(src, p);
    if (SKIP(rel)) continue;
    e.isDirectory() ? walk(p) : files.push(rel);
  }
};
walk(src);

const plan = { add: [], update: [], keep: [], merge: [], conflict: [] };
const actions = [];
const exists = (rel) => fs.existsSync(path.join(dst, rel));
const read = (base, rel) => fs.readFileSync(path.join(base, rel), 'utf8');
// Never write outside the client folder: resolve the nearest existing part of each path, symlinks included.
// The target folder itself may be new; its nearest existing parent decides where it really is.
const realOf = (p) => { let q = p; const tail = []; while (!fs.existsSync(q) && q !== path.dirname(q)) { tail.unshift(path.basename(q)); q = path.dirname(q); } return path.join(fs.realpathSync(q), ...tail); };
const dstReal = realOf(dst);
// Every write goes through safe(): no symlink anywhere on the path below the target folder (dangling
// links included, checked with lstat), and the path must resolve inside the folder. Checked when the
// plan is made and again immediately before each write.
const safe = (rel) => {
  let p = dst;
  for (const part of rel.split(path.sep)) {
    p = path.join(p, part);
    let st; try { st = fs.lstatSync(p); } catch { break; }   // does not exist yet: nothing below it exists either
    if (st.isSymbolicLink()) return false;
  }
  let r; try { r = realOf(path.join(dst, rel)); } catch { return false; }
  return r === dstReal || r.startsWith(dstReal + path.sep);
};
const inside = safe;
const guardWrite = (rel) => { if (!safe(rel)) throw new Error(`refused to write ${rel}: the path contains a symlink or leads outside the folder`); };
const write = (rel, text) => { guardWrite(rel); fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); guardWrite(rel); fs.writeFileSync(path.join(dst, rel), text); };
const copy = (rel) => { guardWrite(rel); fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true }); guardWrite(rel); fs.copyFileSync(path.join(src, rel), path.join(dst, rel)); };

// Fingerprints of the kit's own tools as installed, so an upgrade can tell a client's edit from an old kit file.
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const MANIFEST = path.join('.claude', 'kit-manifest.json');
let manifest = {}, clientOwned = new Set();
try { const m = JSON.parse(read(dst, MANIFEST)); manifest = m.files || {}; clientOwned = new Set(m.client_owned || []); } catch {}
const newManifest = {};
const newClientOwned = new Set();
const refused = [];
const backup = (rel) => { const b = path.join('.claude', 'state', 'upgrade-backup', stampDir, rel); guardWrite(b); fs.mkdirSync(path.dirname(path.join(dst, b)), { recursive: true }); guardWrite(b); fs.copyFileSync(path.join(dst, rel), path.join(dst, b)); };
// Fingerprints of every released kit version, for installs made before fingerprints existed.
let known = {}; try { known = JSON.parse(read(src, path.join('.claude', 'kit-known-hashes.json'))).files || {}; } catch {}
const stampDir = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

for (const rel of files) {
  if (TOOL(rel)) newManifest[rel.split(path.sep).join('/')] = sha(read(src, rel));
  if (!inside(rel)) { refused.push(rel); plan.conflict.push(`${rel}: refused, because the path leads outside the client folder (a symlink). Nothing written there.`); continue; }
  if (upgrade && TOOL(rel) && exists(rel) && read(src, rel) !== read(dst, rel)) {
    const key = rel.split(path.sep).join('/'), cur = sha(read(dst, rel));
    if (rel === KNOWN_HASHES) { plan.update.push(rel); actions.push(() => copy(rel)); continue; }
    // A file the client owns (edited, or unrecognised on a legacy install) stays theirs on every upgrade.
    if (clientOwned.has(key)) { plan.conflict.push(`${rel}: yours (recorded as client-owned). Kept; the new version is in the kit at the same path.`); newClientOwned.add(key); delete newManifest[key]; continue; }
    if (manifest[key] && manifest[key] !== cur) { plan.conflict.push(`${rel}: you changed this kit file since it was installed. Kept yours, and recorded it as yours; the new version is in the kit at the same path.`); newClientOwned.add(key); delete newManifest[key]; continue; }
    if (!manifest[key] && !(known[key] || []).includes(cur)) { plan.conflict.push(`${rel}: no install fingerprint, and it matches no released kit version, so it may be your edit. Kept yours, and recorded it as yours; the new version is in the kit at the same path.`); newClientOwned.add(key); delete newManifest[key]; continue; }
    plan.update.push(manifest[key] ? rel : `${rel} (matched a released kit version; the old file is backed up in .claude/state/upgrade-backup/)`);
    actions.push(() => { backup(rel); copy(rel); });
    continue;
  }
  if (upgrade && rel === 'CLAUDE.md') {
    const shared = exists('FOUNDATION.md') ? 'FOUNDATION.md' : exists('CLAUDE.md') ? 'CLAUDE.md' : null;
    if (!shared) { plan.conflict.push('CLAUDE.md: none found in the client folder. Install instead of upgrading.'); continue; }
    const have = read(dst, shared);
    const rules = read(src, rel).split(/\r?\n/).filter((l) => /^\d+\.\s/.test(l));
    const missing = rules.filter((l) => !have.includes(l.replace(/^\d+\.\s*/, '').slice(0, 50)));
    if (missing.length) plan.conflict.push(`${shared}: ${missing.length} rule(s) in this kit version are not in your file. Add them by hand (renumber as needed):\n      ${missing.join('\n      ')}`);
    else plan.keep.push(`${shared} (has every rule in this kit version)`);
    continue;
  }
  if (!exists(rel)) {
    if (rel === 'CLAUDE.md' || rel === path.join('.claude', 'settings.json') || rel === '.gitignore' || rel === '.gitattributes') { plan.add.push(rel); actions.push(() => copy(rel)); continue; }
    plan.add.push(rel); actions.push(() => copy(rel)); continue;
  }
  if (read(src, rel) === read(dst, rel)) { plan.keep.push(`${rel} (already the same)`); continue; }

  if (rel === path.join('.claude', 'settings.json')) {
    let theirs;
    try { theirs = JSON.parse(read(dst, rel)); } catch { plan.conflict.push(`${rel}: not valid JSON, left alone. Add the hooks from the foundation by hand.`); continue; }
    const ours = JSON.parse(read(src, rel));
    const added = [];
    theirs.hooks = theirs.hooks || {};
    for (const [ev, groups] of Object.entries(ours.hooks || {})) {
      theirs.hooks[ev] = theirs.hooks[ev] || [];
      for (const g of groups) {
        // A kit hook is identified by its script file; if the project already runs it, widen its matcher to
        // at least the kit's coverage and keep whatever the project added.
        const scripts = (g.hooks || []).map((h) => (String(h.command).match(/hooks\/([a-z0-9-]+\.mjs)/) || [])[1]).filter(Boolean);
        const mine = theirs.hooks[ev].filter((tg) => (tg.hooks || []).some((h) => scripts.some((s) => String(h.command).includes('/' + s))));
        if (!mine.length) { theirs.hooks[ev].push(g); added.push(`${ev}${g.matcher ? ` (${g.matcher})` : ''}`); continue; }
        if (g.matcher) for (const tg of mine) {
          if (!tg.matcher) continue;   // no matcher already means every tool
          const have = new Set(tg.matcher.split('|')); const extra = g.matcher.split('|').filter((m) => !have.has(m));
          if (extra.length) { tg.matcher = [...tg.matcher.split('|'), ...extra].join('|'); added.push(`${ev} coverage: ${extra.join(', ')}`); }
        }
      }
    }
    // Permission rules: add the kit's deny and ask rules to theirs; never remove one of theirs.
    for (const k of ['deny', 'ask']) {
      const mine = ours.permissions?.[k] || [];
      theirs.permissions = theirs.permissions || {};
      const have = new Set(theirs.permissions[k] || []);
      const extra = mine.filter((r) => !have.has(r));
      if (extra.length) { theirs.permissions[k] = [...(theirs.permissions[k] || []), ...extra]; added.push(`${extra.length} ${k} rule(s)`); }
    }
    // Sandbox: add the kit's if they have none; if they have one, add the kit's protected paths to it
    // (denyWrite / denyRead), and never change the rest of theirs.
    if (ours.sandbox && !theirs.sandbox) { theirs.sandbox = ours.sandbox; added.push('the Bash sandbox'); }
    else if (ours.sandbox && theirs.sandbox) {
      if (theirs.sandbox.enabled === false) plan.conflict.push(`${rel}: your settings turn the Bash sandbox off, so shell writes to the trust files are not blocked. Left as yours; turn it on to get that protection.`);
      for (const k of ['denyWrite', 'denyRead']) {
        const mine = ours.sandbox.filesystem?.[k] || []; theirs.sandbox.filesystem = theirs.sandbox.filesystem || {};
        const have = new Set(theirs.sandbox.filesystem[k] || []); const extra = mine.filter((x) => !have.has(x));
        if (extra.length) { theirs.sandbox.filesystem[k] = [...(theirs.sandbox.filesystem[k] || []), ...extra]; added.push(`${extra.length} sandbox ${k} path(s)`); }
      }
    }
    if (added.length) { plan.merge.push(`${rel}: add ${added.join(', ')}; existing settings stay`); actions.push(() => write(rel, JSON.stringify(theirs, null, 2) + '\n')); }
    else plan.keep.push(`${rel} (foundation hooks, rules and sandbox already present)`);
    continue;
  }

  if (rel === '.gitignore' || rel === '.gitattributes') {
    const theirs = read(dst, rel);
    const have = new Set(theirs.split(/\r?\n/).map((l) => l.trim()));
    const missing = read(src, rel).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#') && !have.has(l.trim()));
    if (missing.length) { plan.merge.push(`${rel}: add ${missing.length} line(s): ${missing.join(' ')}`); actions.push(() => write(rel, theirs.replace(/\s*$/, '\n') + '\n# Five-layer foundation\n' + missing.join('\n') + '\n')); }
    else plan.keep.push(`${rel} (foundation lines already present)`);
    continue;
  }

  if (rel === 'CLAUDE.md') {
    const theirs = read(dst, rel);
    if (exists('FOUNDATION.md') && read(dst, 'FOUNDATION.md') !== read(src, rel)) { plan.conflict.push('CLAUDE.md: the target already has a different FOUNDATION.md. Both left alone; merge by hand.'); continue; }
    if (!exists('FOUNDATION.md')) { plan.add.push('FOUNDATION.md (the foundation\'s CLAUDE.md, under a new name)'); actions.push(() => write('FOUNDATION.md', read(src, rel))); }
    if (/^@FOUNDATION\.md\s*$/m.test(theirs)) plan.keep.push('CLAUDE.md (already links FOUNDATION.md)');
    else { plan.merge.push('CLAUDE.md: keep your file, add one line at the end: @FOUNDATION.md'); actions.push(() => write(rel, theirs.replace(/\s*$/, '\n') + '\n@FOUNDATION.md\n')); }
    continue;
  }

  if (upgrade && rel.startsWith('.claude-plugin' + path.sep)) { plan.keep.push(`${rel} (the client's own plugin; kept)`); continue; }
  if (rel.startsWith('.claude-plugin' + path.sep)) { plan.conflict.push(`${rel}: the target already has its own plugin file. Kept; merge the foundation's skills path by hand.`); continue; }

  plan.keep.push(`${rel} (yours is kept; the foundation's copy is skipped)`);
}

if (upgrade) {
  const moved = ['use-the-foundation', 'find-next-task', 'foundation-tour', 'expand-the-foundation', 'connect-a-system', 'weekly-review', 'dream']
    .filter((n) => exists(path.join('3-intelligence', 'skills', n)));
  if (moved.length) plan.conflict.push(`3-intelligence/skills/: ${moved.join(', ')} now come from the shared foundation plugin. Install the plugin, then remove these old copies yourself (nothing is deleted by the installer).`);
}
const show = (title, list) => { if (list.length) { console.log(`\n${title} (${list.length})`); list.forEach((l) => console.log(`  ${l}`)); } };
const ver = (rel) => { try { return fs.readFileSync(path.join(rel, '.claude', 'KIT_VERSION'), 'utf8').trim(); } catch { return 'unknown'; } };
console.log(`${apply ? (upgrade ? 'UPGRADE' : 'INSTALL') : 'PREVIEW'}${upgrade ? ` ${ver(dst)} -> ${ver(src)}` : ''}: five-layer foundation -> ${dst}`);
show('UPDATE (kit tools replaced with this version)', plan.update);
show('ADD (new files)', plan.add);
show('MERGE (your file stays, foundation lines added)', plan.merge);
show('KEEP (nothing changes)', plan.keep);
show('NEEDS YOU (left alone)', plan.conflict);

const dreamSettingOff = (() => { try { return /^\s*-\s*Dreaming\s*:\s*`?off/im.test(fs.readFileSync(path.join(dst, '4-trust/dreaming.md'), 'utf8')); } catch { return false; } })();
const dreamPlanned = !noDream && !regulated && !dreamSettingOff && !fs.existsSync(path.join(dst, '.claude/state/dream-off.json'));
show('SCHEDULE', dreamPlanned ? ['Dreaming: a nightly run at 02:00 on this computer reads recent sessions (scrubbed, best effort) and saves proposals locally in .claude/state/dreams/. Turn it off any time: node .claude/hooks/dream.mjs --unschedule. Skip now with --no-dream; use --regulated if conversations can hold health, financial or similar regulated data.'] : []);

if (!apply) {
  console.log(`\nNothing was changed. Run again with --apply to ${upgrade ? 'upgrade' : 'install'}.`);
  process.exit(0);
}
for (const a of actions) { try { a(); } catch (e) { console.error(e.message); } }
// --regulated: this foundation's conversations can hold regulated personal data, so dreaming starts off.
if (regulated) { try { const f = path.join('4-trust', 'dreaming.md'); write(f, read(dst, f).replace(/^(\s*-\s*Dreaming\s*:\s*)`?on`?/im, '$1off').replace(/^(\s*-\s*Regulated data\s*:\s*)`?no`?/im, '$1yes')); console.log('Regulated data: dreaming set to off in 4-trust/dreaming.md.'); } catch (e) { console.error(e.message); } }
for (const k of clientOwned) if (!newClientOwned.has(k)) { try { if (sha(read(dst, k)) !== sha(read(src, k))) newClientOwned.add(k); } catch { newClientOwned.add(k); } }
try { write(MANIFEST, JSON.stringify({ client_owned: [...newClientOwned].sort(), kit_version: (() => { try { return read(src, path.join('.claude', 'KIT_VERSION')).trim(); } catch { return 'unknown'; } })(), files: newManifest }, null, 2) + '\n'); } catch (e) { console.error(e.message); }
// Privacy ignore rules must take effect in git, not just appear in .gitignore (a later "!" rule wins).
let privacyOk = true;
if (spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: dst, encoding: 'utf8' }).stdout.trim() === 'true') {
  const probe = ['CLAUDE.local.md', '.claude/state/x', '.claude/state/dreams/proposal.md', '.claude/state/dream-input-run.md', '.claude/state/dream-names-run.json'];
  const leaks = () => probe.filter((f) => spawnSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: dst }).status !== 0);
  const hadLeaks = leaks().length > 0;
  if (hadLeaks) { try { write('.gitignore', (exists('.gitignore') ? read(dst, '.gitignore').replace(/\s*$/, '\n') : '') + '\n# Five-layer foundation: privacy rules (added again so they take effect)\nCLAUDE.local.md\n.claude/state/\n.claude/state/**\n'); } catch (e) { console.error(e.message); } }
  // Checked every time: an ignore rule does not untrack a file git already tracks.
  const still = leaks();
  const tracked = spawnSync('git', ['ls-files', '.claude/state', 'CLAUDE.local.md'], { cwd: dst, encoding: 'utf8' }).stdout.trim();
  if (tracked) still.push(`already tracked by git: ${tracked.split('\n').join(', ')} (remove with git rm --cached)`);
  if (still.length) { privacyOk = false; console.error(`Privacy rules do not take effect for: ${still.join(', ')}. Dreaming is not scheduled until they do.`); }
  else if (hadLeaks) console.log('.gitignore: privacy rules added again at the end so they take effect (an earlier "!" rule had cancelled them).');
}
// 0.6.0: read-operations.md entries are "connector: operation". Older bare entries no longer pass as reads.
if (upgrade) { try { const old = read(dst, path.join('4-trust', 'read-operations.md')).split(/\r?\n/).filter((l) => /^\s*-\s*`?[a-z0-9_]+`?\s*$/i.test(l)); if (old.length) console.error(`Needs you: 4-trust/read-operations.md has ${old.length} entr${old.length === 1 ? 'y' : 'ies'} in the old format (${old.map((l) => l.trim()).slice(0, 3).join(', ')}). Write each as "- connector: operation"; until then those operations ask before they run.`); } catch {} }
const unsafeRun = refused.length > 0 || !safe(path.join('.claude', 'hooks', 'dream.mjs')) || !safe(path.join('.claude', 'state'));
if (dreamPlanned && unsafeRun) console.error('Dreaming not scheduled: part of the installation path was refused (a symlink or a path outside the folder).');
if (dreamPlanned && privacyOk && !unsafeRun) {
  const s = spawnSync(process.execPath, [path.join(dst, '.claude/hooks/dream.mjs'), '--schedule', '--if-not-off'], { cwd: dst, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dst } });
  console.log((s.stdout || s.stderr || '').trim());
}
console.log(upgrade ? `\nUpgraded. Only the kit's own tools were replaced; your content was not changed, and nothing was deleted.` : `\nInstalled. Nothing was overwritten or deleted.`);
console.log(`Next: open Claude Code inside ${dst} (not a folder above it), then run: node .claude/hooks/check.mjs`);
if (refused.length) { console.error(`${refused.length} path(s) were refused (symlinks or paths outside the folder). The installation is incomplete.`); process.exit(2); }
