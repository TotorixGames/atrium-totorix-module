import { describe, expect, it } from 'vitest';
import {
	BRAND_COLOR,
	buildMessage,
	htmlToDiscord,
	listToDiscord,
	listToHtml,
	splitMarkdown
} from '../discord-markdown';
import { parseChangelogText } from '../schemas';

const IMG = '701b8871-e147-41ba-a1b7-c905add10252';

describe('htmlToDiscord', () => {
	it('converts editor HTML (lists with paragraphs, headings, links) to markdown', () => {
		const { markdown } = htmlToDiscord(
			'<h2>Titel</h2><h3>Neu</h3><p>Der <strong>Chat</strong> &amp; <em>mehr</em>.</p>' +
				'<ul><li><p>eins</p></li><li><p>zwei</p><ul><li><p>tief</p></li></ul></li></ul>' +
				'<ol><li><p>a</p></li></ol>' +
				'<p><a href="https://totorix.shop/x" target="_blank" rel="noopener noreferrer">Link</a></p>'
		);
		expect(markdown).toBe(
			'**Titel**\n\n**Neu**\n\nDer **Chat** & *mehr*.\n\n- eins\n- zwei\n  - tief\n\n1. a\n\n' +
				'[Link](https://totorix.shop/x)'
		);
	});

	it('escapes markdown in text and collects images', () => {
		const r = htmlToDiscord(`<p>a_b *c* |d| # e</p><p><img data-image-id="${IMG}" alt="" /></p>`);
		expect(r.markdown).toBe('a\\_b \\*c\\* \\|d\\| \\# e');
		expect(r.imageIds).toEqual([IMG]);
	});

	it('keeps table rows on one line and quotes as quotes', () => {
		const { markdown } = htmlToDiscord(
			'<table><tbody><tr><td><strong>A</strong></td><td>B</td></tr>' +
				'<tr><td><code>@x@</code></td><td><p>Text</p></td></tr></tbody></table>' +
				'<blockquote><p>eins</p><p>zwei</p></blockquote><p>danach</p>'
		);
		expect(markdown).toBe('**A** · B\n`@x@` · Text\n\n> eins\n> zwei\n\ndanach');
	});
});

describe('splitMarkdown', () => {
	it('cuts at paragraph or word boundaries', () => {
		expect(splitMarkdown('aaaa bbbb\n\ncccc dddd eeee', 12)).toEqual([
			'aaaa bbbb',
			'cccc dddd',
			'eeee'
		]);
	});
});

const EXAMPLE = `📢 Changelog 1.6
Ankunft der Pioniere | Update 1.6
🏆 Achievements
[+] Man kann nun Skills durch Achievements erlangen:
„Feurig gute Träume“ (Töte 1000 Blazes)
„Goldfieber“ (Baue 1000 Gold ab)
[+] Der Abbau von Quarz im Nether wird nun gespeichert

Rang-Updates
[+] /pay * [Betrag] für MVP hinzugefügt
→ Zahle jedem Spieler auf dem Server gleichzeitig Coins
[-] Alter Befehl entfernt

Weiteres
[~] Roadmap aktualisiert
[✓] Playtime-Rendering-Fix`;

describe('parseChangelogText', () => {
	it('turns a pasted changelog post into sections, items and details', () => {
		const sections = parseChangelogText(EXAMPLE);
		expect(sections.map((s) => [s.emoji, s.title, s.items.length])).toEqual([
			['🏆', 'Achievements', 2],
			['', 'Rang-Updates', 2],
			['', 'Weiteres', 2]
		]);
		expect(sections[0]?.items[0]).toEqual({
			kind: 'added',
			text: 'Man kann nun Skills durch Achievements erlangen:',
			details: ['„Feurig gute Träume“ (Töte 1000 Blazes)', '„Goldfieber“ (Baue 1000 Gold ab)']
		});
		expect(sections[1]?.items.map((i) => i.kind)).toEqual(['added', 'removed']);
		expect(sections[2]?.items.map((i) => i.kind)).toEqual(['changed', 'fixed']);
	});
});

describe('list format', () => {
	const sections = parseChangelogText(EXAMPLE);

	it('renders Discord text like the old posts', () => {
		const md = listToDiscord(sections);
		expect(md.split('\n').slice(0, 5)).toEqual([
			'🏆 **Achievements**',
			'[+] Man kann nun Skills durch Achievements erlangen:',
			'\u2003„Feurig gute Träume“ (Töte 1000 Blazes)',
			'\u2003„Goldfieber“ (Baue 1000 Gold ab)',
			'[+] Der Abbau von Quarz im Nether wird nun gespeichert'
		]);
		expect(md).toContain('[+] /pay \\* \\[Betrag\\] für MVP hinzugefügt');
		expect(md).toContain('[-] Alter Befehl entfernt');
	});

	it('renders website HTML with labels and escaped text', () => {
		const html = listToHtml([
			{ emoji: '🏆', title: 'A & B', items: [{ kind: 'removed', text: '<x>', details: ['d'] }] }
		]);
		expect(html).toBe(
			'<h3>🏆 A &amp; B</h3><ul><li><strong>Entfernt:</strong> &lt;x&gt;<ul><li>d</li></ul></li></ul>'
		);
	});
});

describe('buildMessage', () => {
	const entry = {
		version: '1.6',
		title: 'Ankunft der Pioniere | Update 1.6',
		format: 'text' as const,
		contentHtml: '<p>Hallo</p>',
		sections: [],
		type: 'feature' as const,
		releasedAt: '2026-12-15T05:00:00.000Z'
	};
	const opts = {
		storeUrl: 'https://totorix.shop',
		logoUrl: 'https://totorix.shop/apple-touch-icon.png',
		role: '123456789012345678',
		images: [] as string[],
		mention: true
	};

	it('uses the Totorix look: brand colour, logo, changelog heading and title line', () => {
		const msg = buildMessage(entry, { ...opts, images: ['bild-1.webp', 'bild-2.webp'] });
		expect(msg.username).toBe('Totorix');
		expect(msg.avatar_url).toBe(opts.logoUrl);
		expect(msg.embeds[0]).toMatchObject({
			author: { name: 'Totorix', icon_url: opts.logoUrl },
			title: '📢 Changelog 1.6',
			url: 'https://totorix.shop/changelog#v1.6',
			description: '**Ankunft der Pioniere \\| Update 1.6**\n\nHallo',
			color: BRAND_COLOR,
			thumbnail: { url: opts.logoUrl },
			image: { url: 'attachment://bild-1.webp' },
			footer: { text: 'Feature · totorix.shop' }
		});
		// Gallery image shares the url of the main embed
		expect(msg.embeds[1]).toEqual({
			url: 'https://totorix.shop/changelog#v1.6',
			image: { url: 'attachment://bild-2.webp' }
		});
		expect(msg.attachments).toEqual([
			{ id: 0, filename: 'bild-1.webp' },
			{ id: 1, filename: 'bild-2.webp' }
		]);
	});

	it('pings the role only for new messages and never parses mentions from text', () => {
		const msg = buildMessage(entry, opts);
		expect(msg.content).toBe('<@&123456789012345678>');
		expect(msg.allowed_mentions).toEqual({ parse: [], roles: ['123456789012345678'] });
		const update = buildMessage(entry, { ...opts, mention: false });
		expect(update.content).toBeUndefined();
		expect(update.allowed_mentions).toEqual({ parse: [] });
	});

	it('builds the description from the list format', () => {
		const msg = buildMessage(
			{ ...entry, format: 'list', sections: parseChangelogText(EXAMPLE) },
			{ ...opts, logoUrl: '' }
		);
		expect(msg.embeds[0]?.description).toMatch(
			/^\*\*Ankunft der Pioniere \\\| Update 1\.6\*\*\n\n🏆 \*\*Achievements\*\*\n\[\+\] Man kann/
		);
		expect(msg.avatar_url).toBeUndefined();
		expect(msg.embeds[0]?.thumbnail).toBeUndefined();
	});

	it('stays within Discord limits for long texts', () => {
		const long = '<p>' + 'Wort '.repeat(3000) + '</p>';
		const msg = buildMessage({ ...entry, contentHtml: long }, opts);
		const texts = msg.embeds.reduce(
			(n, e) =>
				n +
				(e.title?.length ?? 0) +
				(e.description?.length ?? 0) +
				(e.footer?.text.length ?? 0) +
				(e.author?.name.length ?? 0),
			0
		);
		expect(texts).toBeLessThanOrEqual(6000);
		expect(msg.embeds.every((e) => (e.description?.length ?? 0) <= 4096)).toBe(true);
		expect(msg.embeds.at(-1)?.description).toContain(
			'[Weiterlesen im Changelog](https://totorix.shop/changelog#v1.6)'
		);
	});
});
