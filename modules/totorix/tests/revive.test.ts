import { test, expect } from 'vitest';
import { revive } from '../pages/api';

test('revive: ISO-Zeitstempel werden zu Date, tief in Objekten; andere Strings bleiben', () => {
	const r = revive({
		a: '2026-12-14T09:00:00.000Z',
		b: ['2026-12-14T09:00:00Z', 'x'],
		c: { d: '2026-12-14', n: 1, z: null }
	}) as { a: Date; b: unknown[]; c: unknown };
	expect(r.a).toBeInstanceOf(Date);
	expect(+r.a).toBe(Date.parse('2026-12-14T09:00:00Z'));
	expect(r.b[0]).toBeInstanceOf(Date);
	expect(r.b[1]).toBe('x');
	expect(r.c).toEqual({ d: '2026-12-14', n: 1, z: null });
});
