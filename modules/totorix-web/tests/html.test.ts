import { describe, expect, it } from 'vitest';
import { contentImageIds, sanitizeContent } from '../html';

const A = '0b5a8a1e-0c1f-4c43-9f53-1c2b3d4e5f60';
const B = '9f0e1d2c-3b4a-4596-8877-665544332211';
const only =
	(...ids: string[]) =>
	(id: string) =>
		ids.includes(id);

describe('sanitizeContent', () => {
	it('keeps formatting, tables and code from the old Pocketbase texts', () => {
		const html =
			'<h3>Neu</h3><h4>Klein</h4><p><strong>fett</strong> <code>/spawn</code></p>' +
			'<table><tbody><tr><td colspan="2">Zelle</td></tr></tbody></table><pre>x</pre>';
		expect(sanitizeContent(html, only())).toBe(html);
	});

	it('removes scripts, event handlers, styles and unknown tags', () => {
		const out = sanitizeContent(
			'<p onclick="x()" style="color:red">a</p><script>alert(1)</script><iframe src="x"></iframe><span>b</span>',
			only()
		);
		expect(out).toBe('<p>a</p>b');
	});

	it('allows only http(s)/mailto links and opens them in a new tab', () => {
		expect(sanitizeContent('<a href="javascript:alert(1)">x</a>', only())).toBe(
			'<a target="_blank" rel="noopener noreferrer">x</a>'
		);
		expect(sanitizeContent('<a href="https://totorix.net">x</a>', only())).toBe(
			'<a href="https://totorix.net" target="_blank" rel="noopener noreferrer">x</a>'
		);
	});

	it('keeps only images of this entry, never a free src', () => {
		const html =
			`<p><img data-image-id="${A}" alt="Bild" width="10"></p>` +
			`<p><img data-image-id="${B}"></p>` +
			'<p><img src="data:image/png;base64,AAAA"></p>' +
			'<p><img data-image-id="kein-uuid"></p>';
		expect(sanitizeContent(html, only(A))).toBe(
			`<p><img data-image-id="${A}" alt="Bild" /></p><p></p><p></p><p></p>`
		);
	});
});

describe('contentImageIds', () => {
	it('finds image ids in order without duplicates', () => {
		const html = `<img data-image-id="${B}"><p><img alt="" data-image-id="${A}"></p><img data-image-id="${B}">`;
		expect(contentImageIds(html)).toEqual([B, A]);
	});
});
