import { z } from 'zod';
import { type AnyApiEndpoint, defineEndpoint } from '$lib/sdk/server';
import { connect, PERM } from './db';
import * as v from './server/views';
import { preview } from './server/preview';
import { search } from './server/search';
import { skin } from './server/skin';

const tags = ['Modul: totorix'];
const query = z.record(z.string(), z.string());
const idParams = z.object({ id: z.string().max(64) });
const qs = (q: Record<string, string>) => new URLSearchParams(q);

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

export const endpoints: AnyApiEndpoint[] = [
	view('/overview', 'Übersicht: online, Kennzahlen, letzte Strafen und Bestellungen', () =>
		v.overview()
	),
	view('/players', 'Spieler-Explorer (q, sort, p)', v.players),
	view('/chat', 'Chat-Verlauf (before/after/at, server, events)', v.chat),
	view('/crates', 'Crates: Verteilung, letzte Openings, offene Schlüssel', () => v.crates()),
	view('/items', 'Item-Preise, Verzauberungen, Meistverkauft', () => v.items()),
	view('/server', 'Server: Ränge, Warps, Events, Steuern, Geldmenge, LuckPerms-Log', () =>
		v.server()
	),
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
