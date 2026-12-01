// lab doctor's version note: which installed versions differ from the ones the lab was checked with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { versionDrift, CHECKED } from '../core.mjs';

const checked = { 'Herdr.app': '0.1.18', hc: '0.1.22', pi: '1.5.2' };

test('no drift when every version is the checked one, whatever surrounds the number', () => {
  assert.deepEqual(versionDrift({ 'Herdr.app': '/Applications/Herdr.app 0.1.18', hc: 'hc 0.1.22', pi: '1.5.2' }, checked), []);
});

test('names each program that differs, with both versions', () => {
  assert.deepEqual(versionDrift({ 'Herdr.app': '/Applications/Herdr.app 0.1.18', hc: 'hc 0.1.23', pi: '1.7.0' }, checked),
    ['hc is 0.1.23, checked with 0.1.22', 'pi is 1.7.0, checked with 1.5.2']);
});

test('an older version is drift too', () => {
  assert.deepEqual(versionDrift({ pi: '1.4.9' }, checked), ['pi is 1.4.9, checked with 1.5.2']);
});

test('a program that is missing or prints no version is skipped: its own doctor line reports it', () => {
  assert.deepEqual(versionDrift({ hc: 'unknown', pi: undefined }, checked), []);
});

test('the checked set covers the three programs the lab drives', () => {
  assert.deepEqual(Object.keys(CHECKED).sort(), ['Herdr.app', 'hc', 'pi']);
});
