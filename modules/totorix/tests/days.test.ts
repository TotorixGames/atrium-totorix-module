import { test } from 'vitest';
import assert from 'node:assert/strict';
import { dayKeys } from '../shared/days';

test('dayKeys: lückenlos über die Zeitumstellung, endet am Berliner Heute', () => {
	const keys = dayKeys(10, new Date('2026-03-31T22:30:00Z')); // 00:30 Berlin am 1.4.; Umstellung am 29.3.
	assert.equal(keys.at(-1), '2026-04-01');
	assert.equal(keys[0], '2026-03-23');
	assert.equal(new Set(keys).size, 10);
});
