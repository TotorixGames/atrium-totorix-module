import { test, expect } from 'vitest';
import { ipForms, ipOf } from '../server/ip';

test('ipOf: IPv4 und IPv6 aus Bytes', () => {
	expect(ipOf(Uint8Array.from([77, 8, 30, 225]))).toBe('77.8.30.225');
	expect(ipOf(Uint8Array.from([0x20, 0x01, 0x0d, 0xb8, ...Array(11).fill(0), 1]))).toBe(
		'2001:db8:0:0:0:0:0:1'
	);
	expect(ipOf(null)).toBeNull();
});

test('ipForms: IPv6 auch in ungekürzter Java-Schreibweise', () => {
	expect(ipForms('77.8.30.225')).toEqual(['77.8.30.225']);
	expect(ipForms('2001:db8::1')).toEqual(['2001:db8::1', '2001:db8:0:0:0:0:0:1']);
	expect(ipForms('2a02:810d:0abc::')).toEqual(['2a02:810d:0abc::', '2a02:810d:abc:0:0:0:0:0']);
	expect(ipForms('2001:db8:0:0:0:0:0:1')).toEqual(['2001:db8:0:0:0:0:0:1']);
});
