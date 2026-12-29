-- Size options for clothing (set on the admin page). NULL = the page has no size choice.
ALTER TABLE releases ADD COLUMN sizes TEXT;  -- comma-separated, e.g. 'L,XL'
ALTER TABLE orders ADD COLUMN size TEXT;     -- the size the buyer picked
