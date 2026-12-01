// transcript(): what the lab reads from a pane's Pi session: prompts and replies as text, nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sessionFile, transcriptOf, readSession, repliesSince } from '../core.mjs';
import { parse, decide } from '../expectations.mjs';

const at = n => `2026-11-17T20:54:${String(n).padStart(2, '0')}.000Z`;
const msg = (n, role, text) => ({ type: 'message', id: `m${n}`, timestamp: at(n), message: { role, content: [{ type: 'text', text }] } });

const main = [
  { type: 'session', version: 3, id: 's-main', timestamp: at(0), cwd: '/x' },
  { type: 'session_info', id: 'i', timestamp: at(0), name: 'Main' },
  { type: 'message', id: 'sys', timestamp: at(1), message: { role: 'system', content: 'SYSTEM PROMPT' } },
  msg(2, 'user', 'list three cabin words'),
  { type: 'message', id: 'a1', timestamp: at(3), message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'HIDDEN THOUGHT' }, { type: 'text', text: '1. Lakefront 2. Dock 3. Cozy' }, { type: 'toolCall', id: 'c', name: 'read' }] } },
  { type: 'message', id: 'tr', timestamp: at(4), message: { role: 'toolResult', content: [{ type: 'text', text: 'FILE CONTENTS' }] } },
  { type: 'custom', customType: 'something-else', id: 'x', timestamp: at(4), data: { text: 'CUSTOM ENTRY' } },
  msg(5, 'user', 'ok'),
  msg(6, 'assistant', 'Noted.'),
];
const other = [{ type: 'session', version: 3, id: 's-other', timestamp: at(0), cwd: '/x' }, { type: 'session_info', id: 'i', timestamp: at(0), name: 'Tester' }, msg(1, 'user', 'hi')];

test('a transcript shows prompts and replies: text blocks only, no system prompt, thinking, tool calls or results', () => {
  const items = transcriptOf(main, 'Main');
  assert.deepEqual(items.map(i => `${i.who}: ${i.text}`), [
    'typed: list three cabin words',
    'Main: 1. Lakefront 2. Dock 3. Cozy',
    'typed: ok',
    'Main: Noted.',
  ]);
});

test('sessionFile finds a pane by its session name, newest first, any case', () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-sessions-'));
  const dir = path.join(profile, 'sessions', '--x--');
  fs.mkdirSync(dir, { recursive: true });
  const put = (f, entries, mtime) => { const p = path.join(dir, f); fs.writeFileSync(p, entries.map(e => JSON.stringify(e)).join('\n') + '\n{broken'); fs.utimesSync(p, mtime, mtime); return p; };
  put('a.jsonl', main, 1000);
  const older = put('b.jsonl', other, 2000);
  const newer = put('c.jsonl', other, 3000);
  put('d.jsonl', [...main, { type: 'session_info', name: 'Renamed' }], 4000);
  assert.equal(sessionFile(profile, 'tester'), newer);
  assert.notEqual(sessionFile(profile, 'Tester'), older);
  assert.equal(sessionFile(profile, 'MAIN'), path.join(dir, 'a.jsonl'), 'the last session_info name counts');
  assert.equal(sessionFile(profile, 'Nobody'), undefined);
  assert.equal(sessionFile(path.join(profile, 'missing'), 'Main'), undefined);
  assert.equal(readSession(path.join(dir, 'a.jsonl')).length, main.length + 1, 'a broken line is read as {}');
  fs.rmSync(profile, { recursive: true, force: true });
});

// Pi is fullscreen: a long reply's start leaves the screen and no terminal history keeps it, so a See line on the
// first line of a long reply could never pass. lab_do adds each pane's reply to the current step from its session.
test('repliesSince gives only the pane\'s own replies after a point: no typed text, no earlier replies', () => {
  const items = [
    { who: 'typed', text: '/skill:grilling … SKILL TEXT …' },
    { who: 'Main', text: 'Q1 first round' },
    { who: 'typed', text: 'Yes to all.' },
    { who: 'Main', text: 'Q4 second round,' },
    { who: 'Main', text: 'continued' },
  ];
  assert.equal(repliesSince(items, 0, 'Main'), 'Q1 first round\n\nQ4 second round,\n\ncontinued');
  assert.equal(repliesSince(items, 2, 'Main'), 'Q4 second round,\n\ncontinued');
  assert.equal(repliesSince(items, 6, 'Main'), '');
  assert.ok(!repliesSince(items, 0, 'Main').includes('SKILL TEXT'));
});

test('a See line and a quote match a reply whose start scrolled off, once the reply is in given and saw', () => {
  const [it] = parse('# x\n\n## Opens with a round\nDo (Main): /skill:grilling idea\nExpect (Main): asks numbered questions\nSee (Main): "Q1"\n', 'Main').items;
  const screen = 'Q5 - Reason\n➡️ Yes.';
  const reply = '❓ **Q1** - **Who may withdraw**: Only the buyer?\n\n➡️ Yes.\n\n' + screen;
  const p = { verdict: 'pass', reason: 'ok', evidence: [{ pane: 'Main', quote: 'Q1 - Who may withdraw' }] };
  assert.equal(decide(it, { ...p, evidence: [{ pane: 'Main', quote: 'Q5 - Reason' }] }, { Main: [screen] }, { Main: [screen] }).verdict, 'fail');
  assert.equal(decide(it, p, { Main: [screen, reply] }, { Main: [screen, reply] }).verdict, 'pass');
});
