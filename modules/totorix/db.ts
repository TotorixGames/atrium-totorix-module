import postgres from 'postgres';
import { z } from 'zod';
import { core, errors } from '$lib/sdk/server';
import type { ModuleSettingDefinition } from '$lib/sdk/server';

export const PERM = {
	view: 'totorix.dashboard.view',
	settings: 'totorix.settings.manage',
	website: 'totorix.website.read'
} as const;

const KEYS = { plugin: 'totorix.pluginDatabaseUrl', agora: 'totorix.agoraDatabaseUrl' } as const;
const pgUrl = z
	.string()
	.trim()
	.max(2000)
	.refine((v) => v === '' || /^postgres(ql)?:\/\//.test(v), 'Muss mit postgres:// beginnen');

export const settings: ModuleSettingDefinition[] = [
	{
		key: KEYS.plugin,
		label: 'Plugin-DB (Postgres A)',
		description:
			'Connection-String, z. B. postgres://dashboard_ro:…@plugin-db:5432/prod. Wird verschlüsselt gespeichert. Empfohlen: eigener DB-User nur mit SELECT.',
		schema: pgUrl,
		secret: true
	},
	{
		key: KEYS.agora,
		label: 'Agora-DB (Postgres B, Pantheon)',
		description:
			'Connection-String, z. B. postgres://dashboard_ro:…@agora-db:5432/agora. Wird verschlüsselt gespeichert.',
		schema: pgUrl,
		secret: true
	}
];

// Eigene Typ-Parser (int8, numeric, timestamp); postgres.js typisiert `types` nur als Record.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const options: postgres.Options<any> = {
	max: 5,
	idle_timeout: 30,
	connect_timeout: 10,
	// Läuft gegen Prod: niemals schreiben, keine Abfrage länger als 8s.
	// TimeZone UTC: naive Session-Timestamps sind UTC, now()-Vergleiche und date_trunc müssen dazu passen.
	connection: {
		default_transaction_read_only: true,
		statement_timeout: 8000,
		application_name: 'atrium-totorix',
		TimeZone: 'UTC'
	},
	types: {
		// int8 als Number: alle Werte (Millis, IDs, Versionen) liegen weit unter 2^53.
		int8: { to: 20, from: [20], serialize: String, parse: Number },
		numeric: { to: 1700, from: [1700], serialize: String, parse: Number },
		// timestamp ohne Zone ist in den Plugin-Tabellen UTC (gegen economy_logs geprüft).
		tsUtc: {
			to: 1114,
			from: [1114],
			serialize: (d: Date) => d.toISOString(),
			parse: (s: string) => new Date(s.replace(' ', 'T') + 'Z')
		}
	}
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Sql = postgres.Sql<any>;

// Live-Bindings: alle Abfragen importieren `plugin`/`agora` direkt; `connect()` setzt sie vor jedem Request
// (neu), sobald sich ein Connection-String in den Einstellungen ändert.
export let plugin: Sql;
export let agora: Sql;
let urls = { plugin: '', agora: '' };

export async function connect() {
	const s = await core.settings.getMany([KEYS.plugin, KEYS.agora]);
	const next = {
		plugin: String(s[KEYS.plugin] ?? '').trim(),
		agora: String(s[KEYS.agora] ?? '').trim()
	};
	if (!next.plugin || !next.agora)
		throw errors.unavailable(
			'Datenbank-Verbindungen fehlen: unter Einstellungen → Module → Totorix beide Connection-Strings eintragen.'
		);
	if (next.plugin !== urls.plugin) {
		void plugin?.end({ timeout: 5 });
		plugin = postgres(next.plugin, options);
	}
	if (next.agora !== urls.agora) {
		void agora?.end({ timeout: 5 });
		agora = postgres(next.agora, options);
	}
	urls = next;
}
