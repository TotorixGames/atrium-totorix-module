/** IP aus bytea (Totorix-Bans speichern Adressen roh: 4 Byte IPv4, 16 Byte IPv6). */
export function ipOf(b: Uint8Array | null | undefined): string | null {
	if (!b) return null;
	if (b.length === 4) return [...b].join('.');
	if (b.length === 16)
		return Array.from({ length: 8 }, (_, i) =>
			((b[2 * i]! << 8) | b[2 * i + 1]!).toString(16)
		).join(':');
	return Buffer.from(b).toString('hex');
}
