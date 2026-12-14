import { test, expect } from 'vitest';
import { ipOf } from '../server/ip';

test('ipOf: IPv4 und IPv6 aus Bytes', () => {
	expect(ipOf(Uint8Array.from([77, 8, 30, 225]))).toBe('77.8.30.225');
	expect(ipOf(Uint8Array.from([0x20, 0x01, 0x0d, 0xb8, ...Array(11).fill(0), 1]))).toBe(
		'2001:db8:0:0:0:0:0:1'
	);
	expect(ipOf(null)).toBeNull();
});
