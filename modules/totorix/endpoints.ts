import { isIP } from 'node:net';
import { z } from 'zod';
import { type AnyApiEndpoint, defineEndpoint, errors } from '$lib/sdk/server';
import { connect, PERM } from './db';
import * as v from './server/views';
import { preview } from './server/preview';
import { search } from './server/search';
import { skin } from './server/skin';
import * as w from './server/website';

const tags = ['Modul: totorix'];
// Beliebige Query-Parameter (die Seiten lesen sie selbst). `z.looseObject` statt `z.record`: Für `z.record` kann die
// OpenAPI-Erzeugung keine Parameter ableiten (MissingParameterDataError → /api/v1/openapi.json 500).
const query = z.looseObject({});
const idParams = z.object({ id: z.string().max(64) });
const qs = (q: Record<string, unknown>) =>
	new URLSearchParams(
		Object.entries(q).flatMap(([k, v]) =>
			typeof v === 'string' ? [[k, v] as [string, string]] : []
		)
	);

/** Lesender GET-Endpunkt; stellt vorher die DB-Verbindungen aus den Einstellungen her. */
const view = (path: string, summary: string, run: (q: URLSearchParams) => Promise<unknown>) =>
	defineEndpoint({
		method: 'GET',
		path,
		summary,
		tags,
		permission: PERM.view,
		query,
		handler: async ({ query }) => (await connect(), run(qs(query)))
	});

const playerView = (
	tab: string,
	summary: string,
	run: (id: string, q: URLSearchParams) => Promise<unknown>
) =>
	defineEndpoint({
		method: 'GET',
		path: `/players/:id${tab}`,
		summary,
		tags,
		permission: PERM.view,
		params: idParams,
		query,
		handler: async ({ params, query }) => (await connect(), run(v.playerId(params.id), qs(query)))
	});

/**
 * Öffentliche Website-Endpunkte (Scope `totorix.website.read`): nur Kennzahlen, Ranglisten, Preise und Events.
 * Ein API-Key nur mit diesem Scope bekommt auf alle anderen Endpunkte 403.
 */
const website = (
	path: string,
	summary: string,
	run: (q: URLSearchParams) => Promise<unknown>,
	limit = 600
) =>
	defineEndpoint({
		method: 'GET',
		path: `/website${path}`,
		summary,
		tags,
		permission: PERM.website,
		query,
		rateLimit: { limit, windowSec: 60 },
		handler: async ({ query }) => (await connect(), run(qs(query)))
	});

const websiteEndpoints: AnyApiEndpoint[] = [
	website(
		'/status',
		'Website: Spieler online, registriert, neu (7 Tage), aktiv (24 h), Spielzeit gesamt',
		() => w.websiteStatus()
	),
	website(
		'/toplist',
		'Website: Rangliste (by = playtime | coins, limit 1–50; ohne gebannte Spieler und Team)',
		(q) => {
			const by = (q.get('by') ?? 'playtime') as w.Toplist;
			const limit = Math.min(50, Math.max(1, Number.parseInt(q.get('limit') ?? '10', 10) || 10));
			return w.TOPLISTS.includes(by)
				? w.websiteToplist(by, limit)
				: Promise.reject(errors.validation([{ path: ['by'], message: 'playtime oder coins' }]));
		}
	),
	website('/prices', 'Website: Item-Preise (Kaufen/Verkaufen) je Kategorie', () =>
		w.websitePrices()
	),
	website('/events', 'Website: Server-Events (aktiv/geplant/vergangen)', () => w.websiteEvents()),
	website(
		'/session',
		'Website: Accounts dieser IP aus den letzten 24 h (ip; „Bist du das?“)',
		(q) => {
			const ip = q.get('ip') ?? '';
			return isIP(ip)
				? w.websiteSession(ip)
				: Promise.reject(errors.validation([{ path: ['ip'], message: 'IPv4- oder IPv6-Adresse' }]));
		}
	),
	defineEndpoint({
		method: 'GET',
		path: '/website/player/:name',
		summary: 'Website: Spielerprofil (UUID, Rang, Spielzeit, Coins) oder null',
		tags,
		permission: PERM.website,
		params: z.object({ name: z.string().regex(/^[A-Za-z0-9_]{1,16}$/) }),
		rateLimit: { limit: 600, windowSec: 60 },
		handler: async ({ params }) => (await connect(), w.websitePlayer(params.name))
	}),
	defineEndpoint({
		method: 'GET',
		path: '/website/skin/:kind/:id',
		summary: 'Website: Skin-Bild (face, bust) über den Server',
		tags,
		permission: PERM.website,
		params: z.object({ kind: z.enum(['face', 'bust']), id: z.uuid() }),
		query: z.object({ scale: z.coerce.number().int().min(1).max(16).default(8) }),
		rateLimit: { limit: 1500, windowSec: 60 },
		handler: ({ params, query }) => skin(params.kind, params.id, query.scale)
	})
];

export const endpoints: AnyApiEndpoint[] = [
	...websiteEndpoints,
	view('/overview', 'Übersicht: online, Kennzahlen, letzte Strafen und Bestellungen', () =>
		v.overview()
	),
	view('/players', 'Spieler-Explorer (q, sort, p)', v.players),
	view('/chat', 'Chat-Verlauf (before/after/at, server, events)', v.chat),
	view('/crates', 'Crates: Verteilung, letzte Openings, offene Schlüssel', () => v.crates()),
	view('/items', 'Item-Preise, Verzauberungen, Meistverkauft', () => v.items()),
	view('/server', 'Server: Ränge, Warps, Events, LuckPerms-Log', () => v.server()),
	view('/economy', 'Wirtschaft: Geldmenge, Verlauf, Verteilung, Quellen/Senken (c)', v.economy),
	view('/log', 'Gesamt-Log um einen Zeitpunkt (t, player, src)', v.log),
	view('/punishments', 'Strafen (active, p)', v.punishments),
	view('/search', 'Suche über alle IDs (q, all)', v.searchPage),
	view('/search/hits', 'Suchtreffer (q)', (q) => search((q.get('q') ?? '').slice(0, 2000))),
	view('/record', 'Datensatz (k = Art, id)', v.record),
	view('/preview', 'Hover-Vorschau (q oder chat)', preview),
	playerView('', 'Spieler: Kopfdaten', (id) => v.player(id)),
	playerView('/overview', 'Spieler: Übersicht, Kurzprofil, Aktivität', (id) =>
		v.playerOverview(id)
	),
	playerView('/connections', 'Spieler: IPs, Zweitaccounts, Hosts, Versionen', (id) =>
		v.playerConnections(id)
	),
	playerView(
		'/progress',
		'Spieler: Level, Skills, Achievements, Gempass, Daily, Events, Homes',
		(id) => v.playerProgress(id)
	),
	playerView('/moderation', 'Spieler: Strafen, LuckPerms, Chat, Snapshots', (id) =>
		v.playerModeration(id)
	),
	playerView('/sessions', 'Spieler: Sessions (p)', v.playerSessions),
	playerView('/transactions', 'Spieler: Transaktionen (c, q, u, b, p)', v.playerTransactions),
	playerView('/rewards', 'Spieler: Belohnungen (p)', v.playerRewards),
	playerView('/records', 'Spieler: Pantheon-Records', (id) => v.playerRecords(id)),
	playerView('/audit', 'Spieler: Audit (a, p)', v.playerAudit),
	defineEndpoint({
		method: 'GET',
		path: '/skin/:kind/:id',
		summary: 'Skin-Bild (face, bust) über den Server',
		tags,
		permission: PERM.view,
		params: z.object({ kind: z.enum(['face', 'bust']), id: z.uuid() }),
		query: z.object({ scale: z.coerce.number().int().min(1).max(16).default(8) }),
		// Listen zeigen bis zu 50 Köpfe je Seite
		rateLimit: { limit: 1500, windowSec: 60 },
		handler: ({ params, query }) => skin(params.kind, params.id, query.scale)
	})
];
