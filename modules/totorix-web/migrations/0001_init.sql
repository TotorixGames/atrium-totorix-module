-- Totorix Website & Store: replaces the former Pocketbase collections posts, changelogs,
-- gameplay_features, profiles and purchases. legacy_id = record id in Pocketbase (import is idempotent).

CREATE TABLE IF NOT EXISTS images (
	id text PRIMARY KEY,
	owner_type text CHECK (owner_type IS NULL OR owner_type IN ('post', 'changelog', 'feature')),
	owner_id text,
	alt text CHECK (alt IS NULL OR char_length(alt) <= 300),
	width integer NOT NULL,
	height integer NOT NULL,
	size_bytes integer NOT NULL,
	card_path text NOT NULL,
	full_path text NOT NULL,
	legacy_key text,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS images_owner_idx ON images (owner_type, owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS images_legacy_idx ON images (legacy_key) WHERE legacy_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS posts (
	id text PRIMARY KEY,
	slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 80),
	title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
	excerpt text NOT NULL DEFAULT '' CHECK (char_length(excerpt) <= 500),
	content_html text NOT NULL DEFAULT '',
	cover_image_id text REFERENCES images (id) ON DELETE SET NULL,
	author text NOT NULL DEFAULT '' CHECK (char_length(author) <= 60),
	published boolean NOT NULL DEFAULT false,
	-- display and sort date on the website (Pocketbase: created)
	date timestamptz NOT NULL DEFAULT now(),
	legacy_id text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS posts_slug_idx ON posts (slug);
CREATE UNIQUE INDEX IF NOT EXISTS posts_legacy_idx ON posts (legacy_id) WHERE legacy_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS posts_live_idx ON posts (published, date DESC);

CREATE TABLE IF NOT EXISTS changelogs (
	id text PRIMARY KEY,
	version text NOT NULL CHECK (char_length(version) BETWEEN 1 AND 30),
	title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
	content_html text NOT NULL DEFAULT '',
	type text NOT NULL DEFAULT 'feature'
		CHECK (type IN ('feature', 'improvement', 'fix', 'balance', 'misc')),
	released_at timestamptz NOT NULL DEFAULT now(),
	published boolean NOT NULL DEFAULT false,
	legacy_id text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS changelogs_legacy_idx ON changelogs (legacy_id) WHERE legacy_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS changelogs_live_idx ON changelogs (published, released_at DESC);

CREATE TABLE IF NOT EXISTS features (
	id text PRIMARY KEY,
	title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
	carousel_text text NOT NULL CHECK (char_length(carousel_text) BETWEEN 1 AND 200),
	detail_html text NOT NULL DEFAULT '',
	image_id text REFERENCES images (id) ON DELETE SET NULL,
	sort integer NOT NULL DEFAULT 0,
	published boolean NOT NULL DEFAULT false,
	legacy_id text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS features_legacy_idx ON features (legacy_id) WHERE legacy_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS features_sort_idx ON features (published, sort, title);

-- One profile per Minecraft account; xp = loyalty points from purchases (10 per euro).
CREATE TABLE IF NOT EXISTS profiles (
	id text PRIMARY KEY,
	uuid text NOT NULL CHECK (uuid ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
	name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 32),
	xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
	legacy_id text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_uuid_idx ON profiles (uuid);
CREATE INDEX IF NOT EXISTS profiles_name_idx ON profiles (lower(name));

-- Tebex purchases, written by the store's webhook. A transaction counts exactly once.
CREATE TABLE IF NOT EXISTS purchases (
	id text PRIMARY KEY,
	transaction_id text NOT NULL CHECK (char_length(transaction_id) BETWEEN 1 AND 100),
	profile_id text NOT NULL REFERENCES profiles (id) ON DELETE RESTRICT,
	status text NOT NULL CHECK (status IN ('complete', 'refunded', 'chargeback')),
	amount numeric(12, 2) NOT NULL DEFAULT 0,
	currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
	xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
	products jsonb NOT NULL DEFAULT '[]'::jsonb,
	paid_at timestamptz,
	legacy_id text,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS purchases_txn_idx ON purchases (transaction_id);
CREATE INDEX IF NOT EXISTS purchases_profile_idx ON purchases (profile_id, status);
CREATE INDEX IF NOT EXISTS purchases_paid_idx ON purchases (paid_at DESC);
