import { defineModule, manifestFromPackage } from '$lib/sdk/server';
import pkg from './atrium-module.json';
import { endpoints } from './endpoints';
import { discordSettings } from './discord';
import m0001 from './migrations/0001_init.sql?raw';
import m0002 from './migrations/0002_discord.sql?raw';
import { PERM } from './schemas';

export default defineModule({
	package: pkg,
	manifest: {
		...manifestFromPackage(pkg),
		permissions: [
			PERM.contentManage,
			PERM.purchasesView,
			PERM.websiteRead,
			PERM.purchasesWrite,
			PERM.dataImport
		],
		permissionDescriptions: {
			[PERM.contentManage]:
				'Blog, Changelog und Gameplay-Features des Stores pflegen (mit Bildern)',
			[PERM.purchasesView]: 'Profile mit Treuepunkten und Tebex-Käufe ansehen',
			[PERM.websiteRead]:
				'Veröffentlichte Inhalte und deren Bilder für den Store abrufen (nur API-Key-Scope)',
			[PERM.purchasesWrite]:
				'Käufe aus dem Tebex-Webhook erfassen und zurücknehmen, Bestellungen lesen (nur API-Key-Scope des Stores)',
			[PERM.dataImport]: 'Daten aus Pocketbase importieren (einmalige Übernahme)'
		},
		navigation: [
			{
				label: 'Website & Store',
				icon: 'store',
				path: '/modules/totorix-web',
				anyPermission: [PERM.contentManage, PERM.purchasesView],
				order: 26
			}
		]
	},
	migrations: [
		{ name: '0001_init', sql: m0001 },
		{ name: '0002_discord', sql: m0002 }
	],
	settings: discordSettings,
	endpoints
});
