import { agora } from '../db';
import { namesOf } from './names';

export type ChatLine = {
	id: string;
	at: Date;
	action: string;
	player: string | null;
	name: string | null;
	server: string;
	text: string;
};

const EVENTS = ['pantheon:join', 'pantheon:quit', 'pantheon:switch'];
// UUIDv7: die ersten 48 Bit sind Unix-Millis.
export const v7time = (id: string) => new Date(parseInt(id.replaceAll('-', '').slice(0, 12), 16));

function text(action: string, w: Record<string, string> | null) {
	if (action === 'pantheon:chat') return w?.text ?? '';
	if (action === 'pantheon:join') return `betritt ${w?.to ?? 'das Netzwerk'}`;
	if (action === 'pantheon:quit') return 'verlässt das Netzwerk';
	return `wechselt ${w?.from ?? '?'} → ${w?.to ?? '?'}`;
}

/** Chat-Zeilen um einen Anker (id), aufsteigend sortiert. dir: 'before' = ältere als id, 'after' = neuere. */
export async function chatLines(opts: {
	dir: 'before' | 'after' | 'latest';
	id?: string;
	limit: number;
	events?: boolean;
	server?: string | null;
}) {
	const actions = opts.events ? ['pantheon:chat', ...EVENTS] : ['pantheon:chat'];
	const server = opts.server ?? null;
	const rows =
		opts.dir === 'after'
			? await agora`select id, action, player, server, with_data from pantheon_audit where action = any(${actions}) and id > ${opts.id!}::uuid
				and (${server}::text is null or server = ${server}) order by id asc limit ${opts.limit}`
			: await agora`select id, action, player, server, with_data from pantheon_audit where action = any(${actions})
				and (${opts.id ?? null}::uuid is null or id < ${opts.id ?? null}::uuid)
				and (${server}::text is null or server = ${server}) order by id desc limit ${opts.limit}`;
	if (opts.dir !== 'after') rows.reverse();
	const names = await namesOf(rows.map((r) => r.player));
	return rows.map((r): ChatLine => ({
		id: r.id,
		at: v7time(r.id),
		action: r.action,
		player: r.player,
		name: names[r.player] ?? null,
		server: r.server,
		text: text(r.action, r.with_data)
	}));
}
