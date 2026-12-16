/**
 * Cleaning of the HTML texts (blog, changelog, feature details). The browser sends HTML; the server never trusts it.
 *
 * Allowed is what the `RichTextEditor` produces plus what the old Pocketbase texts contained (tables, code, h4) and
 * images as references to an image of this module (`<img data-image-id="…" alt="…">`, never a free `src`).
 * Server only – `sanitize-html` is not shipped to the browser.
 */
import sanitizeHtml from 'sanitize-html';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const CONTENT_TAGS: readonly string[] = [
	'p',
	'br',
	'strong',
	'b',
	'em',
	'i',
	'u',
	's',
	'ul',
	'ol',
	'li',
	'blockquote',
	'h2',
	'h3',
	'h4',
	'a',
	'hr',
	'code',
	'pre',
	'table',
	'thead',
	'tbody',
	'tr',
	'th',
	'td',
	'img'
];

/**
 * Cleans a text. `images` decides which image ids may stay (usually: images of this entry); other images are
 * removed together with free `src` images.
 */
export function sanitizeContent(html: string, images: (id: string) => boolean): string {
	return sanitizeHtml(html, {
		allowedTags: [...CONTENT_TAGS],
		allowedAttributes: {
			a: ['href', 'target', 'rel'],
			img: ['data-image-id', 'alt'],
			td: ['colspan', 'rowspan'],
			th: ['colspan', 'rowspan']
		},
		allowedSchemes: ['http', 'https', 'mailto'],
		allowedSchemesAppliedToAttributes: ['href'],
		transformTags: {
			a: (_tag, attribs) => ({
				tagName: 'a',
				attribs: { href: attribs.href ?? '', target: '_blank', rel: 'noopener noreferrer' }
			}),
			img: (_tag, attribs) => ({
				tagName: 'img',
				attribs: {
					'data-image-id': (attribs['data-image-id'] ?? '').toLowerCase(),
					alt: (attribs.alt ?? '').slice(0, 300)
				}
			})
		},
		exclusiveFilter: (frame) =>
			frame.tag === 'img' &&
			(!UUID_RE.test(frame.attribs['data-image-id'] ?? '') ||
				!images(frame.attribs['data-image-id'] ?? ''))
	});
}

/** Image ids a text references, in order, without duplicates */
export function contentImageIds(html: string): string[] {
	const ids = new Set<string>();
	for (const m of html.matchAll(/<img\b[^>]*\bdata-image-id="([0-9a-f-]{36})"/gi)) {
		ids.add(m[1]!.toLowerCase());
	}
	return [...ids];
}

/** A text without visible content (`<p></p>`, only whitespace) counts as empty */
export function isEmptyContent(html: string): boolean {
	return sanitizeHtml(html, { allowedTags: ['img'], allowedAttributes: false }).trim() === '';
}
