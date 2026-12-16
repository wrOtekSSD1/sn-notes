-- Rozbudowa tabel sites i employees o nowe pola
ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS bundesland TEXT DEFAULT 'BY',
  ADD COLUMN IF NOT EXISTS logo_data TEXT,
  ADD COLUMN IF NOT EXISTS manager_employee_id VARCHAR(4);

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS photo_data TEXT;
