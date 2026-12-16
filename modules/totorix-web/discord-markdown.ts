/**
 * Converts the sanitized HTML of an entry (`html.ts`) into Discord markdown. Input is always the output of
 * `sanitizeContent`: well-formed, only the allowed tags, attribute values quoted and entities encoded. That is why
 * a small tokenizer is enough here, no full HTML parser.
 */
import { CHANGELOG_TYPE_LABELS, type ChangelogType } from './schemas';

export interface DiscordText {
	/** Markdown for the embed description (not yet cut to Discord's limits) */
	markdown: string;
	/** Image IDs in order of appearance (`<img data-image-id>`) */
	imageIds: string[];
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};

function decode(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
		if (code[0] === '#') {
			const n =
				code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
			return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
		}
		return ENTITIES[code.toLowerCase()] ?? match;
	});
}

/** Text from the editor must not turn into markdown (e.g. `*` or `_` in item names) */
function escape(text: string): string {
	return text.replace(/([\\*_~`|[\]<>#])/g, '\\$1');
}

function attr(attrs: string, name: string): string {
	const m = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(attrs);
	return m ? decode(m[1] ?? '') : '';
}

const BLOCK = new Set([
	'p',
	'h2',
	'h3',
	'h4',
	'ul',
	'ol',
	'blockquote',
	'pre',
	'table',
	'hr',
	'tr'
]);

type ListState = { ordered: boolean; n: number };

export function htmlToDiscord(html: string): DiscordText {
	const imageIds: string[] = [];
	const lists: ListState[] = [];
	let out = '';
	let quote = 0;
	let pre = false;
	let link: { href: string; start: number } | null = null;
	let cell = 0;
	let inCell = false;

	/** Start a new line (with quote prefix); `blank` leaves an empty line before blocks */
	const newline = (blank = false) => {
		// Already at the start of a line (only quote prefix, indent or list marker): nothing to do
		const line = out.slice(out.lastIndexOf('\n') + 1);
		if (out === '' || (line !== '' && /^(> )?\s*(- |\d+\. )?$/.test(line))) return;
		out = out.replace(/[ \t]+$/, '');
		const prefix = quote ? '> ' : '';
		const wanted = blank && !lists.length && !quote ? '\n\n' : '\n';
		if (!out.endsWith(wanted)) out = out.replace(/\n*$/, '') + wanted;
		if (prefix) out += prefix;
	};

	const tokens = html.match(/<\/?[a-z][a-z0-9]*\b[^>]*>|[^<]+/gi) ?? [];
	for (const token of tokens) {
		if (token[0] !== '<') {
			const text = decode(token);
			if (pre) out += text.replace(/```/g, '`\u200b``');
			else {
				// HTML whitespace collapses, line breaks between tags carry no meaning
				const collapsed = text.replace(/\s+/g, ' ');
				if (collapsed.trim() === '' && (out === '' || out.endsWith('\n') || out.endsWith('> ')))
					continue;
				out += escape(collapsed);
			}
			continue;
		}
		const closing = token[1] === '/';
		const m = /^<\/?([a-z0-9]+)([^>]*)>$/i.exec(token);
		if (!m) continue;
		const tag = (m[1] ?? '').toLowerCase();
		const attrs = m[2] ?? '';

		// Paragraphs inside table cells stay on the row's line
		const flowBlock = !(inCell && tag === 'p');
		if (!closing && BLOCK.has(tag) && tag !== 'tr' && flowBlock) newline(true);

		switch (tag) {
			case 'br':
				if (!closing) out += quote ? '\n> ' : '\n';
				break;
			case 'strong':
			case 'b':
				out += '**';
				break;
			case 'em':
			case 'i':
				out += '*';
				break;
			case 'u':
				out += '__';
				break;
			case 's':
				out += '~~';
				break;
			case 'code':
				if (!pre) out += '`';
				break;
			case 'pre':
				pre = !closing;
				out += closing ? '\n```' : '```\n';
				break;
			case 'h2':
			case 'h3':
			case 'h4':
				// Headings render in embeds, but huge; bold text matches the store better
				out += '**';
				break;
			case 'blockquote':
				if (closing) {
					quote -= 1;
					out = out.replace(/(\n> ?)+$/, '');
					newline(true);
				} else {
					quote += 1;
					out += '> ';
				}
				break;
			case 'ul':
			case 'ol':
				if (closing) {
					lists.pop();
					if (!lists.length) newline(true);
				} else lists.push({ ordered: tag === 'ol', n: 0 });
				break;
			case 'li': {
				if (closing) break;
				const list = lists[lists.length - 1];
				newline();
				const indent = '  '.repeat(Math.max(0, lists.length - 1));
				if (list) list.n += 1;
				out += indent + (list?.ordered ? `${list.n}. ` : '- ');
				break;
			}
			case 'a':
				if (closing) {
					if (link) {
						const label = out.slice(link.start).trim() || link.href;
						out = out.slice(0, link.start) + `[${label}](${link.href})`;
					}
					link = null;
				} else {
					const href = attr(attrs, 'href');
					link = /^(https?:|mailto:)/i.test(href)
						? { href: href.replace(/[()\s]/g, encodeURIComponent), start: out.length }
						: null;
				}
				break;
			case 'hr':
				if (!closing) out += '───────────';
				break;
			case 'img': {
				const id = attr(attrs, 'data-image-id');
				if (id && !imageIds.includes(id)) imageIds.push(id);
				break;
			}
			case 'tr':
				if (!closing) {
					newline();
					cell = 0;
				}
				break;
			case 'td':
			case 'th':
				inCell = !closing;
				if (!closing && cell++ > 0) out += ' · ';
				if (tag === 'th') out += '**';
				break;
		}

		if (
			closing &&
			flowBlock &&
			(tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'p' || tag === 'table')
		) {
			newline(true);
		}
	}

	const markdown = out
		// Empty formatting left by images or empty paragraphs
		.replace(/\*\*[ \t]*\*\*|__[ \t]*__|~~[ \t]*~~/g, '')
		.replace(/^> *$/gm, '>')
		.replace(/[ \t]+$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return { markdown, imageIds };
}

/**
 * Splits markdown into pieces of at most `max` characters, preferably at paragraph, then line, then word
 * boundaries.
 */
export function splitMarkdown(markdown: string, max: number): string[] {
	const parts: string[] = [];
	let rest = markdown.trim();
	while (rest.length > max) {
		const window = rest.slice(0, max);
		let cut = window.lastIndexOf('\n\n');
		if (cut < max / 2) cut = window.lastIndexOf('\n');
		if (cut < max / 2) cut = window.lastIndexOf(' ');
		if (cut <= 0) cut = max;
		parts.push(rest.slice(0, cut).trimEnd());
		rest = rest.slice(cut).trimStart();
	}
	if (rest) parts.push(rest);
	return parts;
}

/** Embed colours per type (Discord expects an integer) */
const COLORS: Record<ChangelogType, number> = {
	feature: 0x22c55e,
	improvement: 0x3b82f6,
	fix: 0xf97316,
	balance: 0xa855f7,
	misc: 0x71717a
};

/** Discord limits: description 4096, all embed texts together 6000, at most 10 embeds and 4 gallery images */
const DESCRIPTION_MAX = 4096;
const EMBED_TOTAL_MAX = 6000;

interface Embed {
	title?: string;
	url?: string;
	description?: string;
	color?: number;
	image?: { url: string };
	footer?: { text: string };
	timestamp?: string;
}

/** Message payload: main embed with link, gallery embeds, continuation embeds for long texts */
export function buildMessage(
	entry: {
		version: string;
		title: string;
		contentHtml: string;
		type: ChangelogType;
		releasedAt: string;
	},
	opts: { storeUrl: string; role: string; images: string[]; mention: boolean }
) {
	const url = `${opts.storeUrl}/changelog#v${encodeURIComponent(entry.version)}`;
	const title = `v${entry.version} – ${entry.title}`.slice(0, 256);
	const footer = CHANGELOG_TYPE_LABELS[entry.type] ?? entry.type;
	const more = `\n\n[Weiterlesen im Changelog](${url})`;

	let { markdown } = htmlToDiscord(entry.contentHtml);
	const budget = EMBED_TOTAL_MAX - title.length - footer.length - 50;
	if (markdown.length > budget) {
		markdown = splitMarkdown(markdown, budget - more.length)[0] + '\n…' + more;
	}
	const parts = markdown ? splitMarkdown(markdown, DESCRIPTION_MAX) : [];
	const color = COLORS[entry.type] ?? COLORS.misc;

	const embeds: Embed[] = [
		{
			title,
			url,
			description: parts[0] || undefined,
			color,
			image: opts.images[0] ? { url: `attachment://${opts.images[0]}` } : undefined,
			footer: { text: footer },
			timestamp: entry.releasedAt
		},
		// Same `url` as the main embed: Discord shows these images as a gallery inside it
		...opts.images.slice(1).map((name) => ({ url, image: { url: `attachment://${name}` } })),
		...parts.slice(1).map((description) => ({ description, color }))
	];

	const mention = opts.mention && opts.role;
	return {
		content: mention ? `<@&${opts.role}>` : undefined,
		embeds,
		allowed_mentions: mention ? { parse: [], roles: [opts.role] } : { parse: [] },
		attachments: opts.images.map((filename, id) => ({ id, filename }))
	};
}
