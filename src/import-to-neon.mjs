import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;

async function loadEnv() {
  const envPath = path.resolve('.env');
  try {
    const content = await fs.readFile(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // Brak pliku .env — korzystamy ze zmiennych środowiskowych
  }
}

function splitName(fullName) {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: parts[0] };
  }
  return {
    lastName: parts[0],
    firstName: parts.slice(1).join(' '),
  };
}

/**
 * Zwraca pierwszą literę wyrazu znormalizowaną do wielkiej litery ASCII (A-Z).
 */
function firstAsciiLetter(text) {
  const normalized = (text || 'X')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'L')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  return normalized[0] || 'X';
}

/**
 * Generuje unikalny 4-znakowy kod pracownika:
 * [1. litera nazwiska][losowy znak][1. litera imienia][losowy znak]
 */
function generateEmployeeCode(firstName, lastName, usedCodes) {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const l = firstAsciiLetter(lastName);
  const f = firstAsciiLetter(firstName);

  for (let attempt = 0; attempt < 1000; attempt++) {
    const r1 = alphabet[crypto.randomInt(0, alphabet.length)];
    const r2 = alphabet[crypto.randomInt(0, alphabet.length)];
    const code = `${l}${r1}${f}${r2}`;
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
  throw new Error(`Nie udało się wygenerować unikalnego kodu dla ${lastName} ${firstName}`);
}

async function main() {
  await loadEnv();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Brak DATABASE_URL w .env!');
    process.exit(1);
  }

  const shouldReset = process.argv.includes('--reset');
  const parsedPath = path.resolve('output', 'parsed-reports.json');
  const reports = JSON.parse(await fs.readFile(parsedPath, 'utf8'));

  const invalid = reports.filter((r) => !r.validation?.valid);
  if (invalid.length > 0) {
    console.error(`Przerwano import: ${invalid.length} raportów ma błędy walidacji.`);
    process.exit(1);
  }

  const schemaSql = await fs.readFile(path.resolve('sql', '001_init.sql'), 'utf8');

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  console.log('Połączono z bazą danych Neon PostgreSQL.');

  try {
    await client.query('BEGIN');

    if (shouldReset) {
      await client.query(
        'DROP TABLE IF EXISTS report_workers, reports, employees, sites CASCADE;'
      );
      console.log('Usunięto stare tabele (tryb --reset).');
    }

    await client.query(schemaSql);

    // Wczytanie istniejących pracowników, żeby zachować ich 4-znakowe ID
    const existingEmpsRes = await client.query(
      'SELECT id, full_name FROM employees'
    );
    const nameToCode = new Map();
    const usedCodes = new Set();
    for (const row of existingEmpsRes.rows) {
      nameToCode.set(row.full_name, row.id);
      usedCodes.add(row.id);
    }

    for (const r of reports) {
      // 1. Budowa (sites)
      const siteRes = await client.query(
        `
        INSERT INTO sites (site_number, name, client, address)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (site_number) DO UPDATE SET
          name = COALESCE(EXCLUDED.name, sites.name),
          client = COALESCE(EXCLUDED.client, sites.client),
          address = COALESCE(EXCLUDED.address, sites.address),
          updated_at = NOW()
        RETURNING id
        `,
        [r.projectNumber, r.projectName, r.client, r.address]
      );
      const siteId = siteRes.rows[0].id;

      // 2. Pracownicy (employees) + złożenie tablicy JSONB do raportu
      const reportWorkersJson = [];

      for (const w of r.workers) {
        const { firstName, lastName } = splitName(w.name);
        let empCode = nameToCode.get(w.name);
        if (!empCode) {
          empCode = generateEmployeeCode(firstName, lastName, usedCodes);
          nameToCode.set(w.name, empCode);
        }

        await client.query(
          `
          INSERT INTO employees (
            id, first_name, last_name, full_name, company,
            site_numbers, last_site_number, added_by
          )
          VALUES ($1, $2, $3, $4, $5, ARRAY[$6]::TEXT[], $6, 'import-pdf')
          ON CONFLICT (full_name) DO UPDATE SET
            company = COALESCE(EXCLUDED.company, employees.company),
            site_numbers = (
              SELECT ARRAY(
                SELECT DISTINCT x
                FROM unnest(employees.site_numbers || ARRAY[$6]::TEXT[]) AS x
                ORDER BY x
              )
            ),
            last_site_number = $6,
            updated_at = NOW()
          `,
          [empCode, firstName, lastName, w.name, w.company, r.projectNumber]
        );

        reportWorkersJson.push({
          employee_id: empCode,
          start_time: w.startTime,
          end_time: w.endTime,
          break_minutes: w.breakMinutes,
        });
      }

      // 3. Raport (reports) z workers_count i workers (JSONB)
      const workText = (r.workPerformed || []).join('\n');
      await client.query(
        `
        INSERT INTO reports (
          site_id, site_number, report_number, report_date,
          workers_count, workers, work_performed, special_occurrences
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
        ON CONFLICT (site_number, report_number, report_date) DO UPDATE SET
          workers_count = EXCLUDED.workers_count,
          workers = EXCLUDED.workers,
          work_performed = EXCLUDED.work_performed,
          special_occurrences = EXCLUDED.special_occurrences,
          updated_at = NOW()
        `,
        [
          siteId,
          r.projectNumber,
          r.reportNumber,
          r.date,
          reportWorkersJson.length,
          JSON.stringify(reportWorkersJson),
          workText,
          r.specialOccurrences || '',
        ]
      );
    }

    await client.query('COMMIT');

    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM sites) AS sites,
        (SELECT COUNT(*) FROM employees) AS employees,
        (SELECT COUNT(*) FROM reports) AS reports
    `);
    const sampleEmps = await client.query(
      'SELECT id, full_name, last_site_number FROM employees ORDER BY full_name LIMIT 5'
    );

    console.log('Import zakończony sukcesem!');
    console.log('Stan 3 tabel po imporcie:', counts.rows[0]);
    console.log('Przykładowe 4-znakowe ID pracowników:', sampleEmps.rows);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Błąd importu do bazy:', err);
  process.exit(1);
});
