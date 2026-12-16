/**
 * Profiles and Tebex purchases. Written only by the store (webhook), read by the store (order page, rank detection)
 * and shown in the admin UI. A purchase counts exactly once even if Tebex repeats the webhook; refund and lost
 * chargeback take the XP back.
 */
import { sql } from 'drizzle-orm';
import { isUniqueViolation, type Row, rowsOf, type Tx, toIso } from '$lib/sdk/server';
import { db } from './files';
import type {
	Order,
	Product,
	ProfileRow,
	PurchaseInput,
	PurchaseRow,
	PurchaseStatus
} from './schemas';

const isoOrNull = (v: unknown): string | null => (v == null ? null : toIso(v as string | Date));

function products(v: unknown): Product[] {
	const list = typeof v === 'string' ? (JSON.parse(v) as unknown) : v;
	return Array.isArray(list) ? (list as Product[]) : [];
}

const ORDER_SELECT = sql`SELECT p.*, f.uuid AS profile_uuid, f.name AS profile_name, f.xp AS profile_xp
	FROM purchases p JOIN profiles f ON f.id = p.profile_id`;

function toOrder(r: Row): Order {
	return {
		transactionId: String(r.transaction_id),
		status: String(r.status) as PurchaseStatus,
		amount: Number(r.amount),
		currency: String(r.currency),
		xp: Number(r.xp),
		products: products(r.products),
		paidAt: isoOrNull(r.paid_at),
		profile: {
			uuid: String(r.profile_uuid),
			name: String(r.profile_name),
			xp: Number(r.profile_xp)
		}
	};
}

async function findOrder(tx: Tx, transactionId: string): Promise<Row | undefined> {
	const [r] = await rowsOf(tx, sql`${ORDER_SELECT} WHERE p.transaction_id = ${transactionId}`);
	return r;
}

/** Profile by Minecraft UUID; a changed Minecraft name follows. Concurrent inserts: the first one wins. */
async function ensureProfile(tx: Tx, uuid: string, name: string): Promise<string> {
	const [r] = await rowsOf(
		tx,
		sql`INSERT INTO profiles (id, uuid, name) VALUES (${crypto.randomUUID()}, ${uuid}, ${name})
			ON CONFLICT (uuid) DO UPDATE SET
				name = EXCLUDED.name,
				updated_at = CASE WHEN profiles.name = EXCLUDED.name THEN profiles.updated_at ELSE now() END
			RETURNING id`
	);
	return String(r!.id);
}

/** `payment.completed`: save the purchase and credit XP – both or nothing. */
export async function recordPurchase(input: PurchaseInput): Promise<'created' | 'duplicate'> {
	try {
		return await db().transaction(async (tx) => {
			if (await findOrder(tx, input.transactionId)) return 'duplicate';
			const profileId = await ensureProfile(tx, input.uuid, input.name);
			await tx.execute(
				sql`INSERT INTO purchases (id, transaction_id, profile_id, status, amount, currency, xp, products, paid_at)
					VALUES (${crypto.randomUUID()}, ${input.transactionId}, ${profileId}, 'complete', ${input.amount},
						${input.currency}, ${input.xp}, ${JSON.stringify(input.products)}::jsonb, ${input.paidAt})`
			);
			await tx.execute(
				sql`UPDATE profiles SET xp = xp + ${input.xp}, updated_at = now() WHERE id = ${profileId}`
			);
			return 'created' as const;
		});
	} catch (e) {
		// unique index on transaction_id: a parallel retry already saved the purchase
		if (isUniqueViolation(e)) return 'duplicate';
		throw e;
	}
}

/**
 * `payment.refunded` / `payment.dispute.lost`: set the status and take the XP back (never below 0).
 * @returns `unknown` when the purchase is not stored (e.g. before the webhook existed)
 */
export function reversePurchase(
	transactionId: string,
	status: Exclude<PurchaseStatus, 'complete'>
): Promise<'reversed' | 'already' | 'unknown'> {
	return db().transaction(async (tx) => {
		const [p] = await rowsOf(
			tx,
			sql`SELECT * FROM purchases WHERE transaction_id = ${transactionId} FOR UPDATE`
		);
		if (!p) return 'unknown';
		if (p.status !== 'complete') {
			// XP already taken back; only record a more precise status (refund → chargeback)
			if (p.status !== status) {
				await tx.execute(
					sql`UPDATE purchases SET status = ${status}, updated_at = now() WHERE id = ${String(p.id)}`
				);
			}
			return 'already';
		}
		await tx.execute(
			sql`UPDATE purchases SET status = ${status}, updated_at = now() WHERE id = ${String(p.id)}`
		);
		await tx.execute(
			sql`UPDATE profiles SET xp = GREATEST(0, xp - ${Number(p.xp)}), updated_at = now()
				WHERE id = ${String(p.profile_id)}`
		);
		return 'reversed';
	});
}

/** Order for the store's `/complete` page; `null` while the webhook has not arrived yet */
export async function getOrder(transactionId: string): Promise<Order | null> {
	const r = await db().transaction((tx) => findOrder(tx, transactionId));
	return r ? toOrder(r) : null;
}

/** Products of all paid (not refunded) purchases of a player – the store derives the rank from them */
export async function paidProducts(uuid: string): Promise<Product[]> {
	const rows = await db().transaction((tx) =>
		rowsOf(
			tx,
			sql`SELECT p.products FROM purchases p JOIN profiles f ON f.id = p.profile_id
				WHERE f.uuid = ${uuid} AND p.status = 'complete'`
		)
	);
	return rows.flatMap((r) => products(r.products));
}

// --- Admin lists ----------------------------------------------------------------------------------------------

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

export async function listPurchases(
	q: string | undefined,
	limit: number,
	offset: number
): Promise<{ items: PurchaseRow[]; total: number }> {
	return db().transaction(async (tx) => {
		const where = q
			? sql`WHERE p.transaction_id ILIKE ${like(q)} OR f.name ILIKE ${like(q)} OR f.uuid = ${q.toLowerCase()}`
			: sql``;
		const rows = await rowsOf(
			tx,
			sql`${ORDER_SELECT} ${where} ORDER BY p.paid_at DESC NULLS LAST, p.created_at DESC LIMIT ${limit} OFFSET ${offset}`
		);
		const [c] = await rowsOf(
			tx,
			sql`SELECT count(*)::int AS n FROM purchases p JOIN profiles f ON f.id = p.profile_id ${where}`
		);
		return {
			items: rows.map((r) => ({
				...toOrder(r),
				id: String(r.id),
				createdAt: toIso(r.created_at as string | Date) ?? ''
			})),
			total: Number(c?.n ?? 0)
		};
	});
}

export async function listProfiles(
	q: string | undefined,
	limit: number,
	offset: number
): Promise<{ items: ProfileRow[]; total: number }> {
	return db().transaction(async (tx) => {
		const where = q ? sql`WHERE f.name ILIKE ${like(q)} OR f.uuid = ${q.toLowerCase()}` : sql``;
		const rows = await rowsOf(
			tx,
			sql`SELECT f.*, (SELECT count(*)::int FROM purchases p WHERE p.profile_id = f.id) AS purchases
				FROM profiles f ${where} ORDER BY f.xp DESC, lower(f.name) LIMIT ${limit} OFFSET ${offset}`
		);
		const [c] = await rowsOf(tx, sql`SELECT count(*)::int AS n FROM profiles f ${where}`);
		return {
			items: rows.map((r) => ({
				id: String(r.id),
				uuid: String(r.uuid),
				name: String(r.name),
				xp: Number(r.xp),
				purchases: Number(r.purchases),
				createdAt: toIso(r.created_at as string | Date) ?? ''
			})),
			total: Number(c?.n ?? 0)
		};
	});
}
