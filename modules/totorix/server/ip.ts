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

/**
 * Schreibweisen einer IP, wie sie in `player_srv_player_sessions.ip_address` stehen können: die übergebene und bei
 * IPv6 zusätzlich die ungekürzte Java-Form (`InetAddress.getHostAddress()`: 8 Gruppen, ohne `::`, ohne führende Nullen).
 */
export function ipForms(ip: string): string[] {
	if (!ip.includes(':')) return [ip];
	const [head = '', tail] = ip.toLowerCase().split('::');
	const left = head ? head.split(':') : [];
	const right = tail ? tail.split(':') : [];
	const groups =
		tail === undefined
			? left
			: [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
	const java = groups.map((g) => g.replace(/^0+(?=.)/, '')).join(':');
	return java === ip ? [ip] : [ip, java];
}
