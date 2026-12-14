import { test } from 'vitest';
import assert from 'node:assert/strict';
import { parseQuery } from '../shared/search-parse';

test('UUID ohne Bindestriche wird normalisiert', () => {
	assert.deepEqual(parseQuery(' 5E10B79166E0413DB2618D3171763F84 ').uuids, [
		'5e10b791-66e0-413d-b261-8d3171763f84'
	]);
});
test('UUID wird aus Payload-Text extrahiert', () => {
	assert.deepEqual(parseQuery('rewards:3a39a575-2a90-422b-bcdf-80fd9ffde518:1').uuids, [
		'3a39a575-2a90-422b-bcdf-80fd9ffde518'
	]);
});
test('mehrere UUIDs, keine Doppelten', () => {
	const p = parseQuery(
		'{"a":"5e10b791-66e0-413d-b261-8d3171763f84","b":"5e10b79166e0413db2618d3171763f84","c":"d2fc3deb-9770-490e-973a-5e90ab675739"}'
	);
	assert.equal(p.uuids.length, 2);
});
test('Tebex-ID und Zahl', () => {
	assert.equal(parseQuery('Tebex tbx-74534526a34370-569202').tebex, 'tbx-74534526a34370-569202');
	assert.equal(parseQuery('41654').number, 41654);
	assert.equal(parseQuery('41654a').number, null);
	assert.deepEqual(parseQuery('Kenji1s7').uuids, []);
});
