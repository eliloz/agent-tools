// What goes into the lab's project copy: one rule, leaveOutReason / labCopies in core.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copyProject, labCopies, leaveOutReason } from '../core.mjs';

test('the project\'s code and docs go in; agent instructions, tests of skills, secrets and git stay out', () => {
  for (const f of ['src/domain/bookings.ts', 'GLOSSARY.md', 'README.md', 'test/hold-price.test.ts']) assert.equal(labCopies(f), true, f);
  for (const f of ['AGENTS.md', 'CLAUDE.md', 'packages/api/AGENTS.md', '.pi/settings.json', '.claude/skills/x/SKILL.md', '.agents/skills/x/SKILL.md', 'agents/booking/agent.md']) assert.equal(leaveOutReason(f), 'agent', f);
  for (const f of ['expectations.md', 'docs/expectations.md', '.sandcastle/bench/review/clean/expectations.md', 'old-expectations.txt', 'BASELINE.md', 'lab-scenarios.md', 'lab-reports/x.md']) assert.equal(leaveOutReason(f), 'expectations', f);
  for (const f of ['.env', '.env.local', 'config/secrets.json', 'deploy/id_rsa', 'certs/server.pem']) assert.equal(leaveOutReason(f), 'secret', f);
  assert.equal(leaveOutReason('.git/config'), 'git');
});

test('a real copy holds tracked files only, minus what the rule leaves out and what is withheld by path', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-copy-'));
  const project = path.join(tmp, 'project');
  const put = (f, text = f) => { fs.mkdirSync(path.dirname(path.join(project, f)), { recursive: true }); fs.writeFileSync(path.join(project, f), text); };
  const all = dir => fs.readdirSync(dir, { recursive: true }).filter(f => fs.statSync(path.join(dir, f)).isFile()).map(f => f.split(path.sep).join('/')).sort();
  try {
    for (const f of ['src/bookings.ts', 'GLOSSARY.md', 'docs/notes.md', 'lab-scenarios.md', 'AGENTS.md', '.agents/skills/x/SKILL.md']) put(f);
    put('.agents/skill-tests/x/expectations.md', 'SECRET-EXPECTATION');
    spawnSync('git', ['init', '-q'], { cwd: project });
    spawnSync('git', ['add', '-A'], { cwd: project });
    put('untracked.md');

    const plain = path.join(tmp, 'plain');
    const r = copyProject(project, plain);
    assert.deepEqual(all(plain), ['GLOSSARY.md', 'docs/notes.md', 'src/bookings.ts']);
    assert.equal(spawnSync('grep', ['-rl', 'SECRET-EXPECTATION', plain], { encoding: 'utf8' }).stdout, '');
    assert.deepEqual(r.left.agent.sort(), ['.agents/skill-tests/x/expectations.md', '.agents/skills/x/SKILL.md', 'AGENTS.md']);
    assert.deepEqual(r.left.expectations, ['lab-scenarios.md']);

    // A file withheld by path stays out even when the rule would copy it.
    const named = path.join(tmp, 'named');
    copyProject(project, named, ['docs/notes.md']);
    assert.equal(all(named).includes('docs/notes.md'), false);

    // A skill test keeps the root AGENTS.md: Pi loads it by itself.
    const kept = path.join(tmp, 'kept');
    copyProject(project, kept, [], ['AGENTS.md']);
    assert.equal(all(kept).includes('AGENTS.md'), true);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('like herdr-pi-lab: reports and build or cache folders stay out anywhere', () => {
  for (const f of ['node_modules/x/index.js', 'web/.next/cache.json', 'dist/app.js', 'docs/reports/q3.md', 'py/__pycache__/a.pyc'])
    assert.equal(leaveOutReason(f), 'generated', f);
  for (const f of ['src/build.ts', 'docs/report.md', 'src/dist-utils.ts']) assert.equal(leaveOutReason(f), undefined, f);
});
