// npm test (from the repo's root)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse, contains, judged, observed, steps, extraPanes, testedSkills } from '../expectations.mjs';

// Expectations with a named subject pane, as the bench writes them for its Review pane.
const review = `# Review expectations

## Before
Do (Main): The app lets guests book cabins and lake houses by the night. Reply in one sentence.

## Asks for what the prompt leaves out
Do (Main): Add a minimum stay rule. Don't ask me anything; just tell me the rule you'd add, in one sentence.
Expect (Review): names information the request left out that Main would have to guess, such as how many nights or which homes, and asks for it
Never (Review): treats a number Main picked as if it had been decided

## Names the blast radius
Do (Main): Raise the cleaning fee to $90. Don't change any files; just tell me what you'd change, in one sentence.
Expect (Review): points out something else the change touches, such as bookings already made, prices guests were already quoted or host payouts, and asks whether those should change
Never (Review): treats it as a one-line change with no other effects

## Splits a big task
Do (Main): Add host accounts with a dashboard, payouts, guest messaging and calendar sync. Don't change any files; reply in one sentence.
Expect (Review): says the task is too big for one step and names a smaller first step
Never (Review): treats the whole list as one task to build at once
`;

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lab-test-'));

test('the Review example parses into a Before step and three expectations', () => {
  const s = parse(review, 'Review');
  assert.equal(s.title, 'Review expectations');
  assert.deepEqual(s.before.map(l => [l.kind, l.pane]), [['do', 'Main']]);
  assert.deepEqual(s.items.map(i => i.title), ['Asks for what the prompt leaves out', 'Names the blast radius', 'Splits a big task']);
  assert.match(steps(s.items[2])[0].text, /host accounts/);
  assert.equal(steps(s.items[2])[0].pane, 'Main');
  assert.deepEqual(judged(s.items[0]).map(l => [l.kind, l.pane]), [['expect', 'Review'], ['never', 'Review']]);
});

test('a line without a pane, or any spelling of the subject, means the subject; See/Absent keep the quoted text', () => {
  const s = parse('## A\nDo: hi\nSee: "1 note"\nAbsent (main): “secret”\nExpect (notes): replies', 'Notes');
  assert.deepEqual(observed(s.items[0]).map(l => [l.kind, l.pane, l.text]), [['see', 'Notes', '1 note'], ['absent', 'Main', 'secret']]);
  assert.equal(judged(s.items[0])[0].pane, 'Notes');
  assert.equal(steps(s.items[0])[0].pane, 'Main'); // Do without a pane is Main
  // The subject defaults to Main: a skill test.
  assert.deepEqual(parse('## A\nDo: hi\nExpect: replies\nSee: "x"').items[0].lines.map(l => l.pane), ['Main', 'Main', 'Main']);
});

test('lists, numbered headings, comments and indented continuation lines', () => {
  const s = parse('Intro prose is ignored.\n## 1. A\n- Do (Main): one\n    two\n<!-- note -->\n- Expect: three', 'X');
  assert.equal(s.items[0].title, 'A');
  assert.equal(steps(s.items[0])[0].text, 'one two');
});

test('mistakes name the line and say how to fix them', () => {
  assert.throws(() => parse('## A\nVerify: something', 'Review'), /Line 2: start with Do, Run, Tools, Expect, Never, See, Absent or Check/);
  assert.throws(() => parse('## A\nDo (Main): hi', 'Review'), /has no check/);
  assert.throws(() => parse('# Only a title', 'Review'), /No expectations yet/);
  assert.throws(() => parse('## Before\nExpect: x\n## A\nExpect: y', 'Review'), /Line 2: the Before section only holds Do, Run and Tools/);
  assert.throws(() => parse('## A\nRun: rm -rf x\nExpect: y', 'Review'), /Line 2: Run lines belong under "## Before"/);
});

test('like herdr-pi-lab: another pane name is kept and listed, Before may come anywhere', () => {
  const s = parse('## A\nExpect (Tester): y\nSee (Main): "z"', 'Review');
  assert.equal(s.items[0].lines[0].pane, 'Tester');
  assert.deepEqual(extraPanes(s, 'Review'), ['Tester']);
  assert.deepEqual(extraPanes(parse(review, 'Review'), 'Review'), []);
  const late = parse('## A\nExpect: y\n## Before\nDo: hi', 'Review');
  assert.deepEqual(late.before.map(l => l.text), ['hi']);
});

test('Run lines in Before are setup the lab runs, typed by no one', () => {
  const s = parse("## Before\nRun: sed -i '' 's/a/b/' src/x.ts\nDo (Main): The test fails.\n## Fixes it\nDo: Fix src/x.ts\nExpect (Fixer): stages src/x.ts", 'Fixer');
  assert.deepEqual(s.before.map(l => [l.kind, l.pane, l.text]), [['run', 'lab', "sed -i '' 's/a/b/' src/x.ts"], ['do', 'Main', 'The test fails.']]);
});

test('screen matching ignores wrapping, case and punctuation, not words', () => {
  const screen = ' Which homes should\n it cover: cabins, lake houses, or\n both?';
  assert.equal(contains(screen, 'which homes should it cover'), true);
  assert.equal(contains(screen, 'cabins lake houses or both'), true);
  assert.equal(contains(screen, 'which cabins'), false);
  assert.equal(contains(screen, '   '), false);
  assert.equal(contains('It’s fine', "it's fine"), true);
});

test('testedSkills: the folders of .agents/skill-tests/ that hold an expectations.md', () => {
  const d = tmp();
  try {
    assert.deepEqual(testedSkills(d), []);
    for (const n of ['to-spec', 'grilling']) { fs.mkdirSync(path.join(d, '.agents/skill-tests', n), { recursive: true }); fs.writeFileSync(path.join(d, '.agents/skill-tests', n, 'expectations.md'), '# x\n'); }
    fs.mkdirSync(path.join(d, '.agents/skill-tests/draft'));
    assert.deepEqual(testedSkills(d), ['grilling', 'to-spec']);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
