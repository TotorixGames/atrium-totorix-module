import { test, expect } from 'vitest';
import { bundleText, dailyText, lpText, reasonText } from '../shared/explain';

test('Klartext für Rohwerte, Unbekanntes bleibt', () => {
	expect(reasonText('BUY bone')).toBe('Shop-Kauf: bone');
	expect(reasonText('BUY_REFUND blaze_rod')).toBe('Shop-Kauf erstattet: blaze_rod');
	expect(reasonText('pay from Teekanne39')).toBe('Überweisung von Teekanne39');
	expect(reasonText('ACHIEVEMENTS reward:killzombie0 v1')).toBe(
		'Achievement-Belohnung: killzombie0'
	);
	expect(reasonText('etwas Neues')).toBe('etwas Neues');
	expect(lpText('parent add developer')).toBe('Rang developer hinzugefügt');
	expect(lpText('permission set essentials.fly false')).toBe('Recht essentials.fly verboten');
	expect(lpText('voucher create 4cb7 group=rang-3 duration=-1')).toBe(
		'Rang-Gutschein erstellt: rang-3 (dauerhaft)'
	);
	expect(bundleText('dailyreward:day:2026-12-13')).toBe('Daily-Belohnung vom 13.12.2026');
	expect(bundleText('progression:TRADING:4')).toBe('Skill TRADING Level 4 erreicht');
	expect(dailyText('LOGGED_IN')).toBe('Online, nicht abgeholt');
	expect(reasonText(null)).toBe('');
});
