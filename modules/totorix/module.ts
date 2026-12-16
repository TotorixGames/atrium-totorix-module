import { defineModule, manifestFromPackage } from '$lib/sdk/server';
import pkg from './atrium-module.json';
import { endpoints } from './endpoints';
import { searchProvider } from './server/global-search';
import { PERM, settings } from './db';

export default defineModule({
	package: pkg,
	manifest: {
		...manifestFromPackage(pkg),
		permissions: [PERM.view, PERM.settings, PERM.website],
		permissionDescriptions: {
			[PERM.view]:
				'Totorix-Dashboard ansehen: alle Spielerdaten inkl. IP-Adressen, Chat, Transaktionen und Strafen (nur lesend)',
			[PERM.settings]: 'Verbindungen zu Plugin- und Agora-Datenbank einstellen',
			[PERM.website]:
				'Nur Website-Endpunkte (Scope für den API-Key der Website): Spielerzahlen, Ranglisten ohne gebannte Spieler und Team, Item-Preise, Events und Skin-Bilder. Keine IPs, kein Chat, keine Strafen'
		},
		navigation: [
			// Verbindungen: generisches Formular unter Einstellungen → Module (`settings` unten)
			{
				label: 'Totorix',
				icon: 'users',
				path: '/modules/totorix',
				permission: PERM.view,
				order: 15
			}
		]
	},
	settings,
	migrations: [],
	endpoints,
	search: searchProvider
});
