-- Release pages and the home page lists are built from these columns (see src/pages.js).
-- Rows without a slug/section (e.g. the T-shirt sizes) have no generated page.
ALTER TABLE releases ADD COLUMN slug TEXT;          -- page address: /pages/<slug>.html
ALTER TABLE releases ADD COLUMN section TEXT;       -- 'label', 'distro' or 'merch' list on the home page
ALTER TABLE releases ADD COLUMN list_text TEXT;     -- line on the home page ("[SOLD OUT]" is added automatically)
ALTER TABLE releases ADD COLUMN title TEXT;         -- heading on the release page
ALTER TABLE releases ADD COLUMN price_label TEXT;   -- shown instead of the price in the heading, e.g. PWYC ('' = no price shown)
ALTER TABLE releases ADD COLUMN released_by TEXT;   -- "released by ..." line
ALTER TABLE releases ADD COLUMN image TEXT;         -- cover image URL
ALTER TABLE releases ADD COLUMN link_url TEXT;      -- Discogs/Bandcamp link shown over the cover on hover
ALTER TABLE releases ADD COLUMN overlay_html TEXT;  -- special hover content (imported pages only)
ALTER TABLE releases ADD COLUMN digitals_url TEXT;  -- "digitals here" link (e.g. Bandcamp) under the form / sold out text
ALTER TABLE releases ADD COLUMN embed_html TEXT;    -- SoundCloud/Bandcamp/YouTube player(s)
ALTER TABLE releases ADD COLUMN status TEXT NOT NULL DEFAULT 'available'
  CHECK (status IN ('available', 'sold_out', 'hidden'));
ALTER TABLE releases ADD COLUMN position INTEGER NOT NULL DEFAULT 0; -- higher = nearer the top of its list
CREATE UNIQUE INDEX releases_slug ON releases (slug) WHERE slug IS NOT NULL;
