import { test, expect, vi } from 'vitest';
vi.mock('../db', () => ({ plugin: null, agora: null }));
vi.mock('$lib/sdk/server', () => ({}));
const { v7bound } = await import('../server/log');
const { v7time } = await import('../server/chat');

test('v7bound: Zeit → kleinste UUIDv7, rückwärts wieder dieselbe Zeit', () => {
	const t = new Date('2026-12-07T19:20:00.123Z');
	const id = v7bound(t);
	expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-0000-0000-000000000000$/);
	expect(+v7time(id)).toBe(+t);
});
