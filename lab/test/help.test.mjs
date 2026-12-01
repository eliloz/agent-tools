// The guide, /lab's completions, and finding and trimming a skill's latest report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { completions, help, EXAMPLES } from '../help.mjs';
import { latestSkillReport, reportExcerpt } from '../report.mjs';

test('latestSkillReport and reportExcerpt', () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-help-'));
  const dir = path.join(p, '.agents/skill-tests/grilling/reports');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '2026-11-17-100000-lab-aaaaaa.md'), 'old');
  fs.writeFileSync(path.join(dir, '2026-11-17-110000-lab-bbbbbb.md'), '# Skill grilling · lab report\n\n**All expectations met**\n\n![shot](x.png)\n\n## What each pane showed\n\ntranscript');
  fs.writeFileSync(path.join(dir, '2026-11-17-110000-lab-bbbbbb.png'), '');
  const f = latestSkillReport(p, 'grilling');
  assert.match(f, /110000-lab-bbbbbb\.md$/);
  const ex = reportExcerpt(fs.readFileSync(f, 'utf8'));
  assert.match(ex, /All expectations met/);
  assert.doesNotMatch(ex, /What each pane showed|transcript|!\[/);
  assert.equal(latestSkillReport(p, 'to-spec'), undefined);
  fs.rmSync(p, { recursive: true, force: true });
});

test('completions: subcommands, skill names, test flags; free text is never replaced', () => {
  const skills = () => ['grilling', 'to-spec'];
  assert.equal(completions('', skills), EXAMPLES);
  assert.deepEqual(completions('re', skills).map(i => i.value), ['report skill ']);
  assert.deepEqual(completions('te', skills).map(i => i.value), ['test skill ']);
  assert.deepEqual(completions('test skill ', skills).map(i => i.value), ['test skill grilling ', 'test skill to-spec ']);
  // A typed partial name comes first, as typed, so Enter keeps it.
  assert.deepEqual(completions('test skill gr', skills).map(i => i.value), ['test skill gr', 'test skill grilling ']);
  assert.deepEqual(completions('report skill t', skills).map(i => i.value), ['report skill t', 'report skill to-spec']);
  assert.equal(completions('test skill grilling', skills), null);
  assert.deepEqual(completions('test skill grilling ', skills).map(i => i.value), ['test skill grilling --model ', 'test skill grilling --tester-model ', 'test skill grilling --behind']);
  assert.deepEqual(completions('test skill grilling --behind --t', skills).map(i => i.value), ['test skill grilling --behind --tester-model ']);
  assert.equal(completions('test lab-scenarios.md ', skills), null);
  assert.equal(completions('test Open a pane', skills), null);
  assert.equal(completions('stop', skills), null);
});

test('help: both forms name test and report for skills and the expectations format', () => {
  for (const p of ['lab', '/lab']) {
    const h = help(p);
    assert.match(h, new RegExp(`${p} test skill <name>`));
    assert.match(h, new RegExp(`${p} report skill <name>`));
    assert.match(h, /Absent: "<exact text/);
    assert.doesNotMatch(h, /sidecar/i);
  }
  assert.match(help('lab'), /--runs N/);
  assert.match(help('/lab'), /arrives here as a message/);
});
