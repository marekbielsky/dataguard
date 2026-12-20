import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateIqr } from './calculate-iqr.ts';

test('próbka z outlierem 100 na końcu', () => {
  const r = calculateIqr([10, 11, 12, 13, 14, 15, 16, 17, 100]);
  assert.equal(r.status, 'OK');
  assert.equal(r.q1, 12);
  assert.equal(r.q3, 16);
  assert.equal(r.lower, 6);
  assert.equal(r.upper, 22);
  assert.deepEqual(r.outlierIndices, [8]);
});

test('outlier na początku tablicy', () => {
  const r = calculateIqr([100, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.equal(r.status, 'OK');
  assert.deepEqual(r.outlierIndices, [0]);
});

test('TOO_FEW przy < 8', () => {
  assert.equal(calculateIqr([1, 2, 3, 4, 5, 6, 7]).status, 'TOO_FEW');
});

test('ZERO_IQR przy identycznych wartościach', () => {
  const r = calculateIqr([5, 5, 5, 5, 5, 5, 5, 5]);
  assert.equal(r.status, 'ZERO_IQR');
  assert.equal(r.q1, 5);
  assert.equal(r.q3, 5);
});

test('NON_FINITE rzuca RangeError', () => {
  assert.throws(() => calculateIqr([1, 2, 3, 4, 5, 6, 7, NaN]), /NON_FINITE/);
});

test('nie mutuje wejścia', () => {
  const values = Object.freeze([10, 11, 12, 13, 14, 15, 16, 17, 100]);
  assert.doesNotThrow(() => calculateIqr(values));
});
