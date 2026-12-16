-- SN - notes: schemat 3-tabelowy bazy danych (PostgreSQL / Neon)

CREATE TABLE IF NOT EXISTS sites (
  id SERIAL PRIMARY KEY,
  site_number TEXT NOT NULL UNIQUE,
  name TEXT,
  client TEXT,
  address TEXT,
  bundesland TEXT DEFAULT 'BY',
  gps_lat DOUBLE PRECISION,
  gps_lng DOUBLE PRECISION,
  gps_pin_url TEXT,
  logo_data TEXT,
  manager_employee_id VARCHAR(4),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(4) PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  full_name TEXT NOT NULL UNIQUE,
  company TEXT,
  phone TEXT,
  photo_data TEXT,
  site_numbers TEXT[] NOT NULL DEFAULT '{}',
  last_site_number TEXT,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  added_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  site_number TEXT NOT NULL,
  report_number TEXT NOT NULL,
  report_date DATE NOT NULL,
  workers_count INTEGER NOT NULL DEFAULT 0,
  workers JSONB NOT NULL DEFAULT '[]'::jsonb,
  work_performed TEXT,
  special_occurrences TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  pdf_generated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reports_unique_site_num_date UNIQUE (site_number, report_number, report_date)
);

CREATE INDEX IF NOT EXISTS idx_reports_site_date ON reports(site_number, report_date DESC);
CREATE INDEX IF NOT EXISTS idx_reports_workers_gin ON reports USING GIN (workers);

-- Table to store historic versions of a report
CREATE TABLE IF NOT EXISTS report_versions (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  data JSONB NOT NULL,
  pdf_generated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE TABLE IF NOT EXISTS sites (
  id SERIAL PRIMARY KEY,
  site_number TEXT NOT NULL UNIQUE,
  name TEXT,
  client TEXT,
  address TEXT,
  bundesland TEXT DEFAULT 'BY',
  gps_lat DOUBLE PRECISION,
  gps_lng DOUBLE PRECISION,
  gps_pin_url TEXT,
  logo_data TEXT,
  manager_employee_id VARCHAR(4),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(4) PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  full_name TEXT NOT NULL UNIQUE,
  company TEXT,
  phone TEXT,
  photo_data TEXT,
  site_numbers TEXT[] NOT NULL DEFAULT '{}',
  last_site_number TEXT,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  added_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  site_number TEXT NOT NULL,
  report_number TEXT NOT NULL,
  report_date DATE NOT NULL,
  workers_count INTEGER NOT NULL DEFAULT 0,
  workers JSONB NOT NULL DEFAULT '[]'::jsonb,
  work_performed TEXT,
  special_occurrences TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reports_unique_site_num_date UNIQUE (site_number, report_number, report_date)
);

CREATE INDEX IF NOT EXISTS idx_reports_site_date ON reports(site_number, report_date DESC);
CREATE INDEX IF NOT EXISTS idx_reports_workers_gin ON reports USING GIN (workers);
