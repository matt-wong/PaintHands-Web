CREATE TABLE projects (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name           text NOT NULL CHECK (btrim(name) <> ''),
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_opened_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projects_user_id_last_opened_at_idx
  ON projects (user_id, last_opened_at DESC);

-- Pins of the same picture have the same source_id
CREATE TABLE pins (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id     uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  source_id      text NOT NULL,
  source         text NOT NULL CHECK (source IN ('Unsplash', 'Pixabay', 'Pasted')),
  title          text NOT NULL DEFAULT '',
  creator        text NOT NULL DEFAULT '',
  page_url       text NOT NULL DEFAULT '',
  thumbnail_url  text NOT NULL DEFAULT '',
  url            text NOT NULL DEFAULT '',
  has_saved_copy boolean NOT NULL DEFAULT false,
  brightness     smallint NOT NULL DEFAULT 100 CHECK (brightness BETWEEN 0 AND 200),
  contrast       smallint NOT NULL DEFAULT 100 CHECK (contrast BETWEEN 0 AND 200),
  saturation     smallint NOT NULL DEFAULT 100 CHECK (saturation BETWEEN 0 AND 200),
  hue            smallint NOT NULL DEFAULT 0 CHECK (hue BETWEEN -180 AND 180),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pins_project_id_created_at_idx ON pins (project_id, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON projects, pins TO painthands_app;
