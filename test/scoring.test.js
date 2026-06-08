import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateScore, dayNumber, METRICS, MAX_DAILY_SCORE } from '../server/scoring.js';

test('METRICS has the 9 expected keys', () => {
  assert.deepEqual(METRICS, ['sleep','water','protein','veggies','carbs','sugar','oily','exercise','steps']);
});

test('MAX_DAILY_SCORE is 10', () => {
  assert.equal(MAX_DAILY_SCORE, 10);
});

test('all false scores 0', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, false]));
  assert.equal(calculateScore(log, 'protein'), 0);
});

test('all true with hardest=protein scores 10', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, true]));
  assert.equal(calculateScore(log, 'protein'), 10);
});

test('hardest metric counts double', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, false]));
  log.protein = true;
  assert.equal(calculateScore(log, 'protein'), 2);
});

test('non-hardest metric counts single', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, false]));
  log.water = true;
  assert.equal(calculateScore(log, 'protein'), 1);
});

test('hardest not hit means no bonus', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, true]));
  log.protein = false;
  assert.equal(calculateScore(log, 'protein'), 8); // 8 others × 1
});

test('dayNumber on start date is 1', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-08'), 1);
});

test('dayNumber mid-challenge', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-12'), 5);
});

test('dayNumber clamps to 21 max', () => {
  assert.equal(dayNumber('2026-06-08', '2026-08-01'), 21);
});

test('dayNumber clamps to 1 min before start', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-01'), 1);
});

test('dayNumber returns 21 on the exact last day', () => {
  assert.equal(dayNumber('2026-06-08', '2026-06-28'), 21);
});

test('calculateScore throws on unknown hardestMetric', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, true]));
  assert.throws(() => calculateScore(log, 'dancing'), /Unknown hardestMetric/);
});

test('calculateScore allows null hardestMetric (no bonus)', () => {
  const log = Object.fromEntries(METRICS.map(m => [m, true]));
  assert.equal(calculateScore(log, null), 9);
});
