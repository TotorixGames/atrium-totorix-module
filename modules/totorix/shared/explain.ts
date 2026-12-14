// Klartext für technische Werte aus den Plugins – für Supporter/Mods. Unbekanntes bleibt roh stehen.

const rules =
	(list: [RegExp, (...m: string[]) => string][]) => (raw: string | null | undefined) => {
		if (!raw) return '';
		for (const [re, f] of list) {
			const m = raw.match(re);
			if (m) return f(...m.slice(1));
		}
		return raw;
	};

/** Grund einer Konto-Buchung (Coins, Gems, Reputation, Skillpunkte); bundle = nachgeschlagene Belohnung. */
export const reasonText = (raw: string | null | undefined, bundle?: string | null) =>
	bundle && raw?.startsWith('rewards:') ? `Belohnung: ${bundleText(bundle)}` : reasonRules(raw);
const reasonRules = rules([
	[/^BUY_REFUND (.+)/, (x) => `Shop-Kauf erstattet: ${x}`],
	[/^BUY_PARTIAL_REFUND (.+)/, (x) => `Shop-Kauf teilweise erstattet: ${x}`],
	[/^BUY_CRATE_KEY ?(.*)/, (x) => `Crate-Schlüssel gekauft ${x}`.trim()],
	[/^BUY_PERMISSION (.+)/, (x) => `Recht gekauft: ${x}`],
	[/^BUY (.+)/, (x) => `Shop-Kauf: ${x}`],
	[/^SELL_ALL ?(.*)/, (x) => `Alles verkauft ${x}`.trim()],
	[/^SELL (.+)/, (x) => `Verkauft: ${x}`],
	[/^pay from (.+)/, (x) => `Überweisung von ${x}`],
	[/^pay to (.+)/, (x) => `Überweisung an ${x}`],
	[/^ADMIN_CMD SET (.+)/, (x) => `Team hat Kontostand gesetzt (${x})`],
	[/^ADMIN_CMD ADD (.+)/, (x) => `Team hat gutgeschrieben (${x})`],
	[/^ADMIN_CMD (\w+) ?(.*)/, (a, x) => `Team-Befehl ${a} ${x}`.trim()],
	[/^ACHIEVEMENTS reward:(\S+).*/, (x) => `Achievement-Belohnung: ${x}`],
	[/^achievement (\S+)/, (x) => `Achievement: ${x}`],
	[/^rewards:[0-9a-f-]{36}:\d+$/, () => 'Belohnung ausgezahlt (Crate, Daily, Achievement …)'],
	[/^plot-purchase (\S+)/, (x) => `Plot gekauft (${x}. Plot)`],
	[/^plot-refund (.+)/, (x) => `Plot erstattet (${x})`],
	[/^plot-merge .*/, () => 'Plots zusammengelegt'],
	[/^streetshop:sale:.*/, () => 'Verkauf im eigenen Streetshop'],
	[/^streetshop:buy:.*/, () => 'Kauf in einem Streetshop'],
	[/^streetshop:slot:(\w+):(\d+)/, (c, n) => `Streetshop-Slot ${n} gekauft (${c})`],
	[/^simpleshops:sell-command:trading-level-bonus/, () => 'Bonus durch Trading-Skill (/sell)'],
	[/^simpleshops:sell-npc:trading-level-bonus/, () => 'Bonus durch Trading-Skill (Händler)'],
	[/^simpleshops:sell-command/, () => 'Verkauft über /sell'],
	[/^simpleshops:sell-npc/, () => 'An Händler verkauft'],
	[/^ZSHOP Purchase of (.+)/, (x) => `Shop-Kauf: ${x}`],
	[/^ZSHOP Sale of (.+)/, (x) => `Verkauft: ${x}`],
	[/^DAILY (\w+)/, (x) => `Daily-Belohnung (${x.toLowerCase()})`],
	[/^STARTER/, () => 'Startguthaben'],
	[/^ESSENTIALS BACK/, () => 'Kosten für /back'],
	[/^vault$/i, () => 'Änderung durch ein Plugin (Vault)'],
	[/^Tebex ?(.*)/, (x) => `Tebex-Kauf ${x}`.trim()],
	[/^UPGRADE ?(.*)/, (x) => `Upgrade ${x}`.trim()]
]);

/** LuckPerms-Log-Eintrag („parent add vip“ …). */
export const lpText = rules([
	[/^parent addtemp (\S+) (\S+).*/, (g, d) => `Rang ${g} auf Zeit hinzugefügt (${d})`],
	[/^parent removetemp (\S+).*/, (g) => `Zeitlichen Rang ${g} entfernt`],
	[/^parent add (\S+).*/, (g) => `Rang ${g} hinzugefügt`],
	[/^parent remove (\S+).*/, (g) => `Rang ${g} entfernt`],
	[/^parent set (\S+).*/, (g) => `Rang auf ${g} gesetzt (andere entfernt)`],
	[/^permission settemp (\S+) (\S+) (\S+).*/, (p, v, d) => `Recht ${p} = ${v} auf Zeit (${d})`],
	[/^permission set \* true.*/, () => 'Alle Rechte erteilt (*) – volle Admin-Rechte'],
	[/^permission set (\S+) false.*/, (p) => `Recht ${p} verboten`],
	[/^permission set (\S+).*/, (p) => `Recht ${p} erteilt`],
	[/^permission unset (\S+).*/, (p) => `Recht ${p} entfernt`],
	[/^webeditor add (.+)/, (x) => `Über Web-Editor hinzugefügt: ${x}`],
	[/^webeditor remove (.+)/, (x) => `Über Web-Editor entfernt: ${x}`],
	[/^meta (add|set)prefix (.+)/, (_, x) => `Präfix gesetzt: ${x}`],
	[/^meta removeprefix (.+)/, (x) => `Präfix entfernt: ${x}`],
	[
		/^voucher create \S+ group=(\S+) duration=(\S+)/,
		(g, d) => `Rang-Gutschein erstellt: ${g} (${dur(d)})`
	],
	[/^voucher redeem .*/, () => 'Rang-Gutschein eingelöst'],
	[
		/^voucher upgrade \S+ from=(\S+) to=(\S+) duration=(\S+)/,
		(a, b, d) => `Gutschein aufgewertet: ${a} → ${b} (${dur(d)})`
	]
]);
const dur = (d: string) => (d === '-1' || d === 'infinite' ? 'dauerhaft' : d);

/** Reward-Bundle-ID („crates:open:…“, „dailyreward:day:…“). */
export const bundleText = rules([
	[/^crates:open:.*/, () => 'Crate geöffnet'],
	[/^dailyreward:day:(.+)/, (d) => `Daily-Belohnung vom ${d.split('-').reverse().join('.')}`],
	[/^achievements:(\S+):(\S+)/, (a, l) => `Achievement ${a} (Stufe ${l})`],
	[/^achievements:(\S+)/, (a) => `Achievement ${a}`],
	[/^progression:(\S+):(\d+)/, (s, l) => `Skill ${s} Level ${l} erreicht`],
	[/^voucher:.*/, () => 'Rang-Gutschein']
]);

const map = (m: Record<string, string>) => (raw: string | null | undefined) =>
	raw ? (m[raw] ?? raw) : '';

export const grantStatusText = map({
	APPLIED: 'ausgezahlt',
	PARTIAL: 'teilweise ausgezahlt',
	PENDING: 'wartet (Spieler offline?)',
	FAILED: 'fehlgeschlagen'
});
export const dailyText = map({
	CLAIMED: 'Belohnung abgeholt',
	LOGGED_IN: 'Online, nicht abgeholt',
	SAVED: 'Streak durch Saver gerettet'
});
export const saveCauseText = map({
	DISCONNECT: 'Beim Verlassen',
	WORLD_SAVE: 'Automatische Speicherung',
	SERVER_SHUTDOWN: 'Beim Server-Neustart',
	INVENTORY_COMMAND: 'Team hat Inventar bearbeitet (/invsee)',
	ENDERCHEST_COMMAND: 'Team hat Endertruhe bearbeitet',
	BACKUP_RESTORE: 'Backup wiederhergestellt',
	DEATH: 'Beim Tod'
});
export const endReasonText = map({
	QUIT: 'selbst verlassen',
	NODE_LOST: 'Proxy/Server abgestürzt',
	RECONCILED: 'nachträglich geschlossen'
});
