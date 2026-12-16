/**
 * Shared definitions of the `totorix-web` module (server and pages): permissions, limits, input schemas and the
 * shapes the endpoints return. Pages import only from here and from `pages/`, never from server files.
 */
import { z } from 'zod';

export const MODULE_ID = 'totorix-web';
/** UI path of the module */
export const BASE = '/modules/totorix-web';
/** API path for `apiFetch` (relative to `/api/v1`) */
export const API = '/modules/totorix-web';

export const PERM = {
	/** Admin UI: blog, changelog, gameplay features */
	contentManage: 'totorix-web.content.manage',
	/** Admin UI: profiles and purchases (read only) */
	purchasesView: 'totorix-web.purchases.view',
	/** API key scope of the store: read published content */
	websiteRead: 'totorix-web.website.read',
	/** API key scope of the store: record and reverse purchases, read orders */
	purchasesWrite: 'totorix-web.purchases.write',
	/** One-off import from Pocketbase */
	dataImport: 'totorix-web.data.import'
} as const;

export const CHANGELOG_TYPES = ['feature', 'improvement', 'fix', 'balance', 'misc'] as const;
export type ChangelogType = (typeof CHANGELOG_TYPES)[number];
export const CHANGELOG_TYPE_LABELS: Record<ChangelogType, string> = {
	feature: 'Feature',
	improvement: 'Verbesserung',
	fix: 'Fehlerbehebung',
	balance: 'Balancing',
	misc: 'Sonstiges'
};

export const PURCHASE_STATUSES = ['complete', 'refunded', 'chargeback'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
	complete: 'Bezahlt',
	refunded: 'Erstattet',
	chargeback: 'Rückbuchung'
};

export const IMAGE_VARIANTS = ['card', 'full'] as const;
export type ImageVariant = (typeof IMAGE_VARIANTS)[number];
export const IMAGE_OWNER_TYPES = ['post', 'changelog', 'feature'] as const;
export type ImageOwnerType = (typeof IMAGE_OWNER_TYPES)[number];

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
/** Largest HTML of a single text (inline images are stored as files, so text stays small) */
export const MAX_HTML = 200_000;
export const MAX_SLUG = 80;

const id = z.string().uuid();
const html = z.string().max(MAX_HTML);
const isoDate = z.string().datetime({ offset: true });
const slug = z
	.string()
	.trim()
	.min(1)
	.max(MAX_SLUG)
	.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Nur Kleinbuchstaben, Ziffern und Bindestriche');
const minecraftUuid = z
	.string()
	.regex(
		/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
		'UUID mit Bindestrichen'
	);

export const idParams = z.object({ id });
export const imageParams = z.object({ id, variant: z.enum(IMAGE_VARIANTS) });

// --- Content --------------------------------------------------------------------------------------------------

export const postInput = z.object({
	title: z.string().trim().min(1).max(150),
	slug,
	excerpt: z.string().trim().max(500).default(''),
	contentHtml: html.default(''),
	coverImageId: id.nullable().default(null),
	author: z.string().trim().max(60).default(''),
	published: z.boolean().default(false),
	date: isoDate
});
export type PostInput = z.infer<typeof postInput>;

export const changelogInput = z.object({
	version: z.string().trim().min(1).max(30),
	title: z.string().trim().min(1).max(150),
	contentHtml: html.default(''),
	type: z.enum(CHANGELOG_TYPES),
	releasedAt: isoDate,
	published: z.boolean().default(false)
});
export type ChangelogInput = z.infer<typeof changelogInput>;

export const featureInput = z.object({
	title: z.string().trim().min(1).max(150),
	carouselText: z.string().trim().min(1).max(200),
	detailHtml: html.default(''),
	imageId: id.nullable().default(null),
	sort: z.number().int().min(-100_000).max(100_000).default(0),
	published: z.boolean().default(false)
});
export type FeatureInput = z.infer<typeof featureInput>;

export interface ImageInfo {
	id: string;
	alt: string | null;
	width: number;
	height: number;
}

export interface Post {
	id: string;
	slug: string;
	title: string;
	excerpt: string;
	contentHtml: string;
	cover: ImageInfo | null;
	author: string;
	published: boolean;
	date: string;
	updatedAt: string;
}

export interface Changelog {
	id: string;
	version: string;
	title: string;
	contentHtml: string;
	type: ChangelogType;
	releasedAt: string;
	published: boolean;
	updatedAt: string;
	/** Last time the entry was sent to Discord (admin only, not in the website API) */
	discordSentAt: string | null;
}

export const discordSendInput = z.object({ mode: z.enum(['new', 'update']) });

export interface Feature {
	id: string;
	title: string;
	carouselText: string;
	detailHtml: string;
	image: ImageInfo | null;
	sort: number;
	published: boolean;
	updatedAt: string;
}

// --- Store ----------------------------------------------------------------------------------------------------

export const productSchema = z.object({
	id: z.number().int(),
	name: z.string().max(200),
	quantity: z.number().int().min(1).max(10_000)
});
export type Product = z.infer<typeof productSchema>;

export const purchaseInput = z.object({
	transactionId: z.string().trim().min(1).max(100),
	uuid: minecraftUuid,
	name: z.string().trim().min(1).max(32),
	amount: z.number().min(0).max(1_000_000),
	currency: z.string().regex(/^[A-Z]{3}$/),
	xp: z.number().int().min(0).max(100_000_000),
	products: z.array(productSchema).max(200),
	paidAt: isoDate
});
export type PurchaseInput = z.infer<typeof purchaseInput>;

export const reverseInput = z.object({ status: z.enum(['refunded', 'chargeback']) });
export const txnParams = z.object({ transactionId: z.string().trim().min(1).max(100) });
export const uuidParams = z.object({ uuid: minecraftUuid });

export interface ProfileInfo {
	uuid: string;
	name: string;
	xp: number;
}

export interface Order {
	transactionId: string;
	status: PurchaseStatus;
	amount: number;
	currency: string;
	xp: number;
	products: Product[];
	paidAt: string | null;
	profile: ProfileInfo;
}

export interface PurchaseRow extends Order {
	id: string;
	createdAt: string;
}

export interface ProfileRow extends ProfileInfo {
	id: string;
	purchases: number;
	createdAt: string;
}

export const listQuery = z.object({
	q: z.string().trim().max(100).optional(),
	limit: z.coerce.number().int().min(1).max(200).default(50),
	offset: z.coerce.number().int().min(0).max(1_000_000).default(0)
});

// --- Import from Pocketbase -----------------------------------------------------------------------------------

/** Values exactly as in Pocketbase; images were uploaded beforehand (`POST /import/images`) */
export const importInput = z.object({
	posts: z
		.array(postInput.extend({ legacyId: z.string().min(1).max(40) }))
		.max(1000)
		.default([]),
	changelogs: z
		.array(changelogInput.extend({ legacyId: z.string().min(1).max(40) }))
		.max(1000)
		.default([]),
	features: z
		.array(featureInput.extend({ legacyId: z.string().min(1).max(40) }))
		.max(1000)
		.default([]),
	profiles: z
		.array(
			z.object({
				legacyId: z.string().min(1).max(40),
				uuid: minecraftUuid,
				name: z.string().trim().min(1).max(32),
				xp: z.number().int().min(0),
				createdAt: isoDate
			})
		)
		.max(20_000)
		.default([]),
	purchases: z
		.array(
			purchaseInput.omit({ uuid: true, name: true }).extend({
				legacyId: z.string().min(1).max(40),
				profileLegacyId: z.string().min(1).max(40),
				status: z.enum(PURCHASE_STATUSES),
				paidAt: isoDate.nullable(),
				createdAt: isoDate
			})
		)
		.max(50_000)
		.default([])
});
export type ImportInput = z.infer<typeof importInput>;

export interface ImportResult {
	posts: number;
	changelogs: number;
	features: number;
	profiles: number;
	purchases: number;
}
