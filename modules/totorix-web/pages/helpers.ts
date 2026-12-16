import { ApiClientError, apiFetch } from '$lib/sdk/client';
import { API, type ImageInfo, type ImageOwnerType, type ImageVariant } from '../schemas';

/** Error text for a toast or an error state */
export function errorText(err: unknown, fallback: string): string {
	if (err instanceof ApiClientError) return err.message || fallback;
	return err instanceof Error ? err.message : fallback;
}

/** Field errors from a validation response (`details: [{ path, message }]`) */
export function fieldErrors(err: unknown): Record<string, string> {
	const out: Record<string, string> = {};
	if (!(err instanceof ApiClientError) || !Array.isArray(err.details)) return out;
	for (const d of err.details as { path?: unknown[]; message?: string }[]) {
		const key = String(d.path?.[0] ?? '');
		if (key && d.message && !out[key]) out[key] = d.message;
	}
	return out;
}

export const imageSrc = (id: string, variant: ImageVariant = 'full') =>
	`/api/v1${API}/images/${id}/${variant}`;

/** Uploads an image for an entry (`ownerId` null: new entry, attached on save) */
export async function uploadImage(
	file: File,
	ownerType: ImageOwnerType,
	ownerId: string | null
): Promise<ImageInfo> {
	const form = new FormData();
	form.set('file', file);
	form.set('ownerType', ownerType);
	if (ownerId) form.set('ownerId', ownerId);
	return apiFetch<ImageInfo>(`${API}/images`, { method: 'POST', body: form });
}

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' });
const dateTimeFormat = new Intl.DateTimeFormat('de-DE', {
	dateStyle: 'medium',
	timeStyle: 'short'
});
export const formatDate = (iso: string | null) => (iso ? dateFormat.format(new Date(iso)) : '–');
export const formatDateTime = (iso: string | null) =>
	iso ? dateTimeFormat.format(new Date(iso)) : '–';

/** ISO → value of `<input type="datetime-local">` (local time) */
export function toLocalInput(iso: string): string {
	const d = new Date(iso);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Value of `<input type="datetime-local">` → ISO; empty or invalid = now */
export function fromLocalInput(value: string): string {
	const d = value ? new Date(value) : new Date();
	return Number.isNaN(+d) ? new Date().toISOString() : d.toISOString();
}

export function formatMoney(amount: number, currency: string): string {
	return new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(amount);
}

/** Message payload as returned by the preview endpoint (subset the preview renders) */
export interface DiscordEmbed {
	author?: { name: string; icon_url?: string };
	title?: string;
	url?: string;
	description?: string;
	color?: number;
	image?: { url: string };
	thumbnail?: { url: string };
	footer?: { text: string; icon_url?: string };
	timestamp?: string;
}
export interface DiscordPayload {
	username?: string;
	avatar_url?: string;
	content?: string;
	embeds: DiscordEmbed[];
	attachments: { id: number; filename: string }[];
}
