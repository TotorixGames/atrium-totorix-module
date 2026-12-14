// Skin-Bilder über den Server laden: die CSP von Atrium erlaubt nur Bilder vom eigenen Ursprung.
const SOURCES = {
	face: (id: string, scale: number) =>
		`https://api.mineatar.io/face/${id.replaceAll('-', '')}?scale=${scale}`,
	bust: (id: string) => `https://laby.net/api/v3/render/bust/${id}.png?width=350&height=350`
};
// shortcut: Prozess-Cache mit fester Obergrenze (FIFO), bei mehreren Instanzen/viel Last auf einen echten Cache umstellen.
const cache = new Map<string, Promise<{ body: ArrayBuffer; type: string } | null>>();
const MAX = 1000;

export async function skin(kind: keyof typeof SOURCES, id: string, scale: number) {
	const key = `${kind}:${id}:${scale}`;
	let hit = cache.get(key);
	if (!hit) {
		hit = fetch(SOURCES[kind](id, scale), { signal: AbortSignal.timeout(5000) })
			.then(async (r) =>
				r.ok
					? { body: await r.arrayBuffer(), type: r.headers.get('content-type') ?? 'image/png' }
					: null
			)
			.catch(() => null);
		if (cache.size >= MAX) cache.delete(cache.keys().next().value!);
		cache.set(key, hit);
	}
	const img = await hit;
	if (!img) {
		cache.delete(key); // Fehler nicht cachen
		return new Response(null, { status: 404 });
	}
	return new Response(img.body, {
		headers: {
			'content-type': img.type.startsWith('image/') ? img.type : 'image/png',
			'cache-control': 'private, max-age=86400'
		}
	});
}
