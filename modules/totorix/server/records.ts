import { errors } from '$lib/sdk/server';
import { plugin, agora } from '../db';
import { storeLabel } from './search';
import { recHref } from '../shared/format';

const error = (_: number, m: string): never => {
	throw errors.notFound(m);
};

type Row = Record<string, unknown>;
export type RecordView = {
	title: string;
	kind: string;
	player?: string | null;
	fields: Row;
	sections: { title: string; rows: Row[] }[];
	links?: { label: string; href: string }[];
};

const one = <T>(rows: T[]) => rows[0] ?? error(404, 'Nicht gefunden');
const LOG_TABLES = [
	'economy_logs',
	'eco_gems_logs',
	'eco_rep_logs',
	'abilities_skillpoints_logs'
] as const;

const handlers: Record<string, (id: [string, ...string[]]) => Promise<RecordView>> = {
	async grant([id]) {
		const g = one(await plugin`select * from rewards_grants where grant_id = ${id}::uuid`);
		const prefix = `rewards:${id}:%`;
		const [components, revision, ...logs] = await Promise.all([
			plugin`select * from rewards_grant_components where grant_id = ${id}::uuid order by idx`,
			plugin`select revision, content_hash, payload, first_seen, retired from rewards_revisions where bundle_id = ${g.bundle_id} and revision = ${g.revision}`,
			...LOG_TABLES.map(
				(t) =>
					plugin`select ${t} as tabelle, version, relative_change, reason, created_at from ${plugin(t)} where uuid = ${g.player_id} and idempotency_key like ${prefix}`
			)
		]);
		return {
			title: g.bundle_id ?? id,
			kind: 'Reward-Grant',
			player: g.player_id,
			fields: g,
			sections: [
				{ title: 'Komponenten', rows: components },
				{ title: 'Gebuchte Transaktionen', rows: logs.flat() },
				{ title: 'Bundle-Revision', rows: revision }
			]
		};
	},

	async doc([store, ...rest]) {
		const id = rest.join('/');
		const d = one(await agora`select * from pantheon_doc where store = ${store} and id = ${id}`);
		const data = (d.data ?? {}) as Row;
		const sections: RecordView['sections'] = [];
		let player = (data.player ?? data.owner ?? data.receiver ?? null) as string | null;
		let fields: Row = {
			store: d.store,
			id: d.id,
			version: d.version,
			updated_at: d.updated_at,
			expires_at: d.expires_at,
			...data
		};

		if (store === 'pantebex:orders' && typeof data.raw === 'string') {
			const raw = JSON.parse(data.raw);
			const s = raw.subject ?? {};
			const uid = s.customer?.username?.id as string | undefined;
			player =
				uid?.length === 32
					? uid.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
					: player;
			fields = {
				store,
				id,
				Typ: raw.type,
				Datum: raw.date,
				Status: s.status?.id,
				Kunde: player,
				Preis: s.price ? `${s.price.amount} ${s.price.currency}` : null,
				version: d.version
			};
			const [attempts, gems] = await Promise.all([
				agora`select id, data from pantheon_doc where store = 'pantebex:delivery_attempts' and coalesce(data->>'transaction_id', '') = ${id}`,
				plugin`select uuid, version, relative_change, reason, created_at from eco_gems_logs where reason = ${'Tebex ' + id}`
			]);
			sections.push(
				{
					title: 'Produkte',
					rows: (s.products ?? []).map((p: Row) => ({
						id: p.id,
						name: p.name,
						quantity: p.quantity
					}))
				},
				{
					title: 'Lieferversuche',
					rows: attempts.map(({ id, data: { ctx, ...rest } }) => ({
						id,
						...rest,
						values: ctx?.values
					}))
				},
				{ title: 'Gem-Buchungen', rows: gems },
				{ title: 'Webhook (roh)', rows: [{ raw }] }
			);
		}
		const links = data.transaction_id
			? [
					{
						label: `Bestellung ${data.transaction_id}`,
						href: recHref('doc', 'pantebex:orders', String(data.transaction_id))
					}
				]
			: [];
		if (store === 'rankvoucher:vouchers') {
			const [gifts, legacy] = await Promise.all([
				agora`select id, data from pantheon_doc where store = 'rankvoucher:gifts' and data->>'voucher' = ${id}`,
				plugin`select * from rankvoucher where id::text = ${id}`
			]);
			sections.push(
				{ title: 'Geschenke', rows: gifts.map((g) => ({ id: g.id, ...g.data })) },
				{ title: 'Plugin-DB (rankvoucher)', rows: legacy }
			);
		}
		if (store === 'rankvoucher:gifts' && data.voucher) {
			sections.push({
				title: 'Voucher',
				rows: await agora`select id, data from pantheon_doc where store = 'rankvoucher:vouchers' and id = ${String(data.voucher)}`
			});
		}
		return { title: id, kind: storeLabel(store), player, fields, sections, links };
	},

	async voucher([id]) {
		const v = one(await plugin`select * from rankvoucher where id = ${id}::uuid`);
		const [gifts, doc] = await Promise.all([
			plugin`select * from rankvoucher_gift_history where voucher_id = ${id}::uuid`,
			agora`select store, id, data from pantheon_doc where store = 'rankvoucher:vouchers' and id = ${id}`
		]);
		return {
			title: id,
			kind: 'Rang-Voucher (Plugin-DB)',
			player: v.owner,
			fields: v,
			sections: [
				{ title: 'Geschenke', rows: gifts },
				{ title: 'Pantheon-Dokument', rows: doc }
			]
		};
	},

	async husksync([id]) {
		const h = one(
			await plugin`select version_uuid, player_uuid, timestamp, save_cause, pinned, length(data) as bytes from husksync_user_data where version_uuid = ${id}::uuid`
		);
		return {
			title: h.save_cause,
			kind: 'HuskSync-Snapshot',
			player: h.player_uuid,
			fields: h,
			sections: []
		};
	},

	async streetshop([id]) {
		const s = one(await plugin`select * from streetshop_shop where shop_id = ${id}::uuid`);
		return {
			title: `Shop in ${s.world}`,
			kind: 'Streetshop',
			player: s.owner_id,
			fields: s,
			sections: [
				{
					title: 'Angebote',
					rows: await plugin`select * from streetshop_offering where shop_id = ${id}::uuid order by slot`
				}
			]
		};
	},

	async audit([id]) {
		const a = one(await agora`select * from pantheon_audit where id = ${id}::uuid`);
		const trace = a.trace
			? await agora`select id, action, player, server, with_data from pantheon_audit where trace = ${a.trace} and id <> ${id}::uuid order by id`
			: [];
		return {
			title: a.action,
			kind: 'Audit-Eintrag',
			player: a.player,
			fields: a,
			sections: [{ title: 'Gleicher Trace', rows: trace }]
		};
	},

	async idempotency([id]) {
		const r = one(await agora`select * from pantheon_idempotency where idempotency_key = ${id}`);
		return { title: id, kind: 'Idempotency-Key', fields: r, sections: [] };
	},

	async session([id]) {
		const s = one(
			await plugin`select s.*, h.hostname from player_srv_player_sessions s left join player_srv_hostnames h using (hostname_id) where session_id = ${Number(id)}`
		);
		const [servers, logs, achievements] = await Promise.all([
			plugin`select server_name, duration_millis, recorded_at from player_srv_session_server_playtime where session_id = ${s.session_id} order by recorded_at`,
			plugin`select l.version, l.created_at, l.relative_change, l.reason from internal_economy_logs_session i
				join economy_logs l on l.uuid = i.log_uuid and l.version = i.log_version where i.session_id = ${s.session_id} order by l.version desc limit 300`,
			plugin`select objective_id, completion_time from achievements_objective_completions where session_id = ${s.session_id} order by completion_time`
		]);
		const net = logs.reduce((a, l) => a + Number(l.relative_change), 0);
		return {
			title: `Session #${s.session_id}`,
			kind: 'Session',
			player: s.player_id,
			fields: { ...s, 'Coins netto (max. 300 Buchungen)': net },
			sections: [
				{ title: 'Server', rows: servers },
				{ title: 'Achievements', rows: achievements },
				{ title: 'Coin-Buchungen', rows: logs }
			]
		};
	},

	async punishment([id]) {
		const p = one(await plugin`select * from totorix_punishments where id = ${Number(id)}`);
		const active =
			await plugin`select * from totorix_active_punishments where punishment_id = ${p.id}`;
		return {
			title: `#${p.id} ${p.reason ?? ''}`,
			kind: 'Strafe',
			player: p.victim_uuid,
			fields: { ...p, aktiv: active.length > 0 },
			sections: []
		};
	},

	async bundle(parts) {
		const id = parts.join('/');
		const [revisions, stats, recent] = await Promise.all([
			plugin`select revision, content_hash, payload, first_seen, retired from rewards_revisions where bundle_id = ${id} order by revision`,
			plugin`select status, count(*)::int as anzahl, count(distinct player_id)::int as spieler from rewards_grants where bundle_id = ${id} group by 1`,
			plugin`select grant_id, player_id, revision, status, claimed_at from rewards_grants where bundle_id = ${id} order by claimed_at desc nulls last limit 50`
		]);
		if (!revisions.length && !stats.length) error(404, 'Bundle nicht gefunden');
		return {
			title: id,
			kind: 'Belohnungs-Bundle',
			fields: { bundle_id: id, revisionen: revisions.length },
			sections: [
				{ title: 'Grants nach Status', rows: stats },
				{ title: 'Revisionen', rows: revisions },
				{ title: 'Letzte Grants', rows: recent }
			]
		};
	},

	// Generischer Zeilen-Viewer; Tabelle/Spalte nur aus information_schema, nie aus der URL direkt.
	async rows([db, table, column, ...value]) {
		const sql = db === 'agora' ? agora : db === 'plugin' ? plugin : error(404, 'Unbekannte DB');
		if (!table || !column) error(404, 'Unbekannte Tabelle/Spalte');
		const [ok] =
			await sql`select 1 from information_schema.columns where table_schema = 'public' and table_name = ${table} and column_name = ${column}`;
		if (!ok) error(404, 'Unbekannte Tabelle/Spalte');
		const v = value.join('/');
		const rows = await sql`select * from ${sql(table!)} where ${sql(column!)} = ${v} limit 101`;
		// Binär-/Riesenspalten (z. B. husksync data) nicht ausliefern.
		const clean = rows
			.slice(0, 100)
			.map((r) =>
				Object.fromEntries(
					Object.entries(r).map(([k, x]) => [
						k,
						x instanceof Uint8Array
							? `‹${x.length} Bytes›`
							: typeof x === 'string' && x.length > 2000
								? x.slice(0, 2000) + '…'
								: x
					])
				)
			);
		return {
			title: `${table}.${column} = ${v}`,
			kind: `Zeilen (${db === 'plugin' ? 'Plugin-DB' : 'Agora'})`,
			fields: {},
			sections: [{ title: `${rows.length > 100 ? 'Erste 100' : rows.length} Zeilen`, rows: clean }]
		};
	}
};

export async function loadRecord(kind: string, id: string[]): Promise<RecordView> {
	const h = handlers[kind] ?? error(404, 'Unbekannter Typ');
	try {
		return await h(id as [string, ...string[]]);
	} catch (e) {
		// Ungültige UUID/Zahl in der URL → 404 statt 500.
		if ((e as { code?: string }).code === '22P02') error(404, 'Ungültige ID');
		throw e;
	}
}
