import { gunzipSync } from 'node:zlib';

// Minimaler NBT-Leser für Paper ItemStack.serializeAsBytes() (gzip, Big-Endian).
function readNbt(buf: Buffer) {
	let o = 0;
	const str = () => {
		const n = buf.readUInt16BE(o);
		o += 2;
		return buf.toString('utf8', o, (o += n));
	};
	const arr = (rd: () => unknown) => {
		const n = buf.readInt32BE(o);
		o += 4;
		return Array.from({ length: n }, rd);
	};
	const tag = (t: number): unknown => {
		switch (t) {
			case 1:
				return buf.readInt8(o++);
			case 2:
				return buf.readInt16BE((o += 2) - 2);
			case 3:
				return buf.readInt32BE((o += 4) - 4);
			case 4:
				return buf.readBigInt64BE((o += 8) - 8);
			case 5:
				return buf.readFloatBE((o += 4) - 4);
			case 6:
				return buf.readDoubleBE((o += 8) - 8);
			case 7:
				return arr(() => buf.readInt8(o++));
			case 8:
				return str();
			case 9: {
				const et = buf.readInt8(o++);
				return arr(() => tag(et));
			}
			case 10: {
				const c: Record<string, unknown> = {};
				for (let ct; (ct = buf.readInt8(o++));) c[str()] = tag(ct);
				return c;
			}
			case 11:
				return arr(() => tag(3));
			case 12:
				return arr(() => tag(4));
			default:
				throw new Error(`NBT-Tag ${t} unbekannt`);
		}
	};
	if (buf.readInt8(o++) !== 10) throw new Error('kein NBT-Compound');
	str();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- NBT ist frei strukturiert
	return tag(10) as Record<string, any>;
}

// Text-Component (String, {text, extra}, Liste) → Klartext.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Text-Component ist frei strukturiert
export const plain = (c: any): string =>
	c == null
		? ''
		: typeof c === 'string'
			? c
			: Array.isArray(c)
				? c.map(plain).join('')
				: (c.text ?? '') + plain(c.extra);

export function itemLabel(b64: string): string {
	try {
		const n = readNbt(gunzipSync(Buffer.from(b64, 'base64')));
		const comp = n.components ?? {};
		const id = String(n.id ?? '?').replace(/^minecraft:/, '');
		const name = plain(comp['minecraft:custom_name'] ?? comp['minecraft:item_name']);
		const owner = comp['minecraft:profile']?.name;
		return `${n.count > 1 ? `${n.count}× ` : ''}${name ? `„${name}“ (${id})` : id}${owner ? ` von ${owner}` : ''}`;
	} catch {
		return 'Item (nicht lesbar)';
	}
}

// Ersetzt eingebettete Item-Blobs (auch tief in Objekten/Arrays) durch ihren Namen; Dates u. ä. bleiben unangetastet.
export const readableItems = <T>(v: T): T =>
	typeof v === 'string'
		? (v.replace(/H4sI[A-Za-z0-9+/=]+/g, itemLabel) as T)
		: Array.isArray(v)
			? (v.map(readableItems) as T)
			: v && Object.getPrototypeOf(v) === Object.prototype
				? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, readableItems(x)])) as T)
				: v;
