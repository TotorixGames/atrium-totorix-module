import { describe, expect, it } from 'vitest';
import { buildMessage, htmlToDiscord, splitMarkdown } from '../discord-markdown';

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

describe('buildMessage', () => {
	const entry = {
		version: '2.1',
		title: 'Chat',
		contentHtml: '<p>Hallo</p>',
		type: 'feature' as const,
		releasedAt: '2026-12-15T05:00:00.000Z'
	};

	it('links to the store, pings only on new messages and never parses mentions from text', () => {
		const msg = buildMessage(entry, {
			storeUrl: 'https://totorix.shop',
			role: '123456789012345678',
			images: ['bild-1.webp', 'bild-2.webp'],
			mention: true
		});
		expect(msg.content).toBe('<@&123456789012345678>');
		expect(msg.allowed_mentions).toEqual({ parse: [], roles: ['123456789012345678'] });
		expect(msg.embeds[0]).toMatchObject({
			title: 'v2.1 – Chat',
			url: 'https://totorix.shop/changelog#v2.1',
			description: 'Hallo',
			image: { url: 'attachment://bild-1.webp' },
			footer: { text: 'Feature' }
		});
		// Gallery image shares the url of the main embed
		expect(msg.embeds[1]).toEqual({
			url: 'https://totorix.shop/changelog#v2.1',
			image: { url: 'attachment://bild-2.webp' }
		});
		expect(msg.attachments).toEqual([
			{ id: 0, filename: 'bild-1.webp' },
			{ id: 1, filename: 'bild-2.webp' }
		]);

		const update = buildMessage(entry, {
			storeUrl: 'https://totorix.shop',
			role: '1',
			images: [],
			mention: false
		});
		expect(update.content).toBeUndefined();
		expect(update.allowed_mentions).toEqual({ parse: [] });
	});

	it('stays within Discord limits for long texts', () => {
		const long = '<p>' + 'Wort '.repeat(3000) + '</p>';
		const msg = buildMessage(
			{ ...entry, contentHtml: long },
			{ storeUrl: 'https://totorix.shop', role: '', images: [], mention: false }
		);
		const texts = msg.embeds.reduce(
			(n, e) =>
				n + (e.title?.length ?? 0) + (e.description?.length ?? 0) + (e.footer?.text.length ?? 0),
			0
		);
		expect(texts).toBeLessThanOrEqual(6000);
		expect(msg.embeds.every((e) => (e.description?.length ?? 0) <= 4096)).toBe(true);
		expect(msg.embeds.at(-1)?.description).toContain(
			'[Weiterlesen im Changelog](https://totorix.shop/changelog#v2.1)'
		);
	});
});
