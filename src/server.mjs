// Auto‑generated server after fixing syntax errors
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import pg from 'pg';
import https from 'node:https';

const { Pool } = pg;

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const PUBLIC_DIR = path.resolve('public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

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
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // no .env
  }
}

function firstAsciiLetter(text) {
  const normalized = (text || 'X')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'L')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  return normalized[0] || 'X';
}

async function generateUniqueEmployeeId(pool, firstName, lastName) {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const l = firstAsciiLetter(lastName);
  const f = firstAsciiLetter(firstName);
  const existing = await pool.query('SELECT id FROM employees');
  const used = new Set(existing.rows.map((r) => r.id));
  for (let i = 0; i < 1000; i++) {
    const r1 = alphabet[crypto.randomInt(0, alphabet.length)];
    const r2 = alphabet[crypto.randomInt(0, alphabet.length)];
    const code = `${l}${r1}${f}${r2}`;
    if (!used.has(code)) return code;
  }
  throw new Error('Nie udało się wygenerować unikalnego ID pracownika');
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function handleApi(req, res, url, pool) {
  const pathname = url.pathname;
  const method = req.method;

  // --- SITES ---
  if (pathname === '/api/sites' && method === 'GET') {
    const result = await pool.query('SELECT * FROM sites ORDER BY site_number ASC');
    return sendJson(res, 200, result.rows);
  }

  if (pathname === '/api/sites' && method === 'POST') {
    const b = await readJsonBody(req);
    const result = await pool.query(
      `INSERT INTO sites (site_number, name, client, address, bundesland, gps_lat, gps_lng, gps_pin_url, logo_data, manager_employee_id, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        b.site_number,
        b.name || null,
        b.client || null,
        b.address || null,
        b.bundesland || 'BY',
        b.gps_lat ?? null,
        b.gps_lng ?? null,
        b.gps_pin_url || null,
        b.logo_data || null,
        b.manager_employee_id || null,
        b.notes || null,
      ]
    );
    return sendJson(res, 201, result.rows[0]);
  }

  const siteMatch = pathname.match(/^\/api\/sites\/(\d+)$/);
  if (siteMatch && method === 'PUT') {
    const id = Number.parseInt(siteMatch[1], 10);
    const b = await readJsonBody(req);
    const result = await pool.query(
      `UPDATE sites SET
         site_number = COALESCE($1, site_number),
         name = $2,
         client = $3,
         address = $4,
         bundesland = $5,
         gps_lat = $6,
         gps_lng = $7,
         gps_pin_url = $8,
         logo_data = $9,
         manager_employee_id = $10,
         notes = $11,
         updated_at = NOW()
       WHERE id = $12
       RETURNING *`,
      [
        b.site_number,
        b.name || null,
        b.client || null,
        b.address || null,
        b.bundesland || 'BY',
        b.gps_lat ?? null,
        b.gps_lng ?? null,
        b.gps_pin_url || null,
        b.logo_data || null,
        b.manager_employee_id || null,
        b.notes || null,
        id,
      ]
    );
    if (!result.rows.length) return sendJson(res, 404, { error: 'Nie znaleziono budowy' });
    return sendJson(res, 200, result.rows[0]);
  }

  // --- EMPLOYEES ---
  if (pathname === '/api/employees' && method === 'GET') {
    const result = await pool.query('SELECT * FROM employees ORDER BY last_name ASC, first_name ASC');
    return sendJson(res, 200, result.rows);
  }

  if (pathname === '/api/employees' && method === 'POST') {
    const b = await readJsonBody(req);
    const firstName = (b.first_name || '').trim();
    const lastName = (b.last_name || '').trim();
    if (!firstName || !lastName) {
      return sendJson(res, 400, { error: 'Wymagane imię i nazwisko' });
    }
    const id = b.id?.trim().toUpperCase() || (await generateUniqueEmployeeId(pool, firstName, lastName));
    const fullName = `${lastName} ${firstName}`;
    const result = await pool.query(
      `INSERT INTO employees (id, first_name, last_name, full_name, company, phone, photo_data, site_numbers, last_site_number, permissions, added_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        id,
        firstName,
        lastName,
        fullName,
        b.company || null,
        b.phone || null,
        b.photo_data || null,
        Array.isArray(b.site_numbers) ? b.site_numbers : [],
        b.last_site_number || null,
        Array.isArray(b.permissions) ? b.permissions : [],
        b.added_by || 'www',
      ]
    );
    return sendJson(res, 201, result.rows[0]);
  }

  const empMatch = pathname.match(/^\/api\/employees\/([A-Za-z0-9]{4})$/);
  if (empMatch && method === 'PUT') {
    const id = empMatch[1].toUpperCase();
    const b = await readJsonBody(req);
    const firstName = (b.first_name || '').trim();
    const lastName = (b.last_name || '').trim();
    const fullName = `${lastName} ${firstName}`.trim();
    const result = await pool.query(
      `UPDATE employees SET
         first_name = $1,
         last_name = $2,
         full_name = $3,
         company = $4,
         phone = $5,
         photo_data = $6,
         site_numbers = $7,
         last_site_number = $8,
         permissions = $9,
         added_by = $10,
         updated_at = NOW()
       WHERE id = $11
       RETURNING *`,
      [
        firstName,
        lastName,
        fullName,
        b.company || null,
        b.phone || null,
        b.photo_data || null,
        Array.isArray(b.site_numbers) ? b.site_numbers : [],
        b.last_site_number || null,
        Array.isArray(b.permissions) ? b.permissions : [],
        b.added_by || null,
        id,
      ]
    );
    if (!result.rows.length) return sendJson(res, 404, { error: 'Nie znaleziono pracownika' });
    return sendJson(res, 200, result.rows[0]);
  }

  // --- REPORTS ---
  if (pathname === '/api/reports' && method === 'GET') {
    const siteNumber = url.searchParams.get('site_number');
    const params = [];
    let where = '';
    if (siteNumber) {
      params.push(siteNumber);
      where = 'WHERE r.site_number = $1';
    }
    const result = await pool.query(
      `SELECT r.id, r.site_id, r.site_number, r.report_number,
              TO_CHAR(r.report_date, 'YYYY-MM-DD') AS report_date,
              r.workers_count, r.workers, r.work_performed, r.special_occurrences,
              r.created_at, r.updated_at,
              s.name AS site_name, s.client AS site_client, s.address AS site_address
         FROM reports r
         JOIN sites s ON s.id = r.site_id
         ${where}
         ORDER BY r.report_date DESC, r.report_number DESC`,
      params
    );
    return sendJson(res, 200, result.rows);
  }

  // CREATE REPORT WITH VERSIONING (V0)
  if (pathname === '/api/reports' && method === 'POST') {
    const b = await readJsonBody(req);
    const siteRes = await pool.query('SELECT id, site_number FROM sites WHERE site_number = $1', [b.site_number]);
    if (!siteRes.rows.length) {
      return sendJson(res, 400, { error: `Nieznany numer budowy: ${b.site_number}` });
    }
    const siteId = siteRes.rows[0].id;
    const workers = Array.isArray(b.workers) ? b.workers : [];
    const version = 0;
    const result = await pool.query(
      `INSERT INTO reports (site_id, site_number, report_number, report_date, workers_count, workers, work_performed, special_occurrences, version, pdf_generated)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
       RETURNING id, site_id, site_number, report_number, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date,
                 workers_count, workers, work_performed, special_occurrences, version, pdf_generated, created_at, updated_at`,
      [
        siteId,
        b.site_number,
        b.report_number,
        b.report_date,
        workers.length,
        JSON.stringify(workers),
        b.work_performed || '',
        b.special_occurrences || '',
        version,
        false,
      ]
    );
    const report = result.rows[0];
    await pool.query(
      `INSERT INTO report_versions (report_id, version, data, pdf_generated)
       VALUES ($1, $2, $3, $4)`,
      [report.id, version, JSON.stringify(report), false]
    );
    return sendJson(res, 201, report);
  }

  const reportMatch = pathname.match(/^\/api\/reports\/(\d+)$/);
  if (reportMatch && method === 'PUT') {
    const id = Number.parseInt(reportMatch[1], 10);
    const b = await readJsonBody(req);
    const siteRes = await pool.query('SELECT id FROM sites WHERE site_number = $1', [b.site_number]);
    if (!siteRes.rows.length) {
      return sendJson(res, 400, { error: `Nieznany numer budowy: ${b.site_number}` });
    }
    const workers = Array.isArray(b.workers) ? b.workers : [];
    const result = await pool.query(
      `UPDATE reports SET
         site_id = $1,
         site_number = $2,
         report_number = $3,
         report_date = $4,
         workers_count = $5,
         workers = $6::jsonb,
         work_performed = $7,
         special_occurrences = $8,
         updated_at = NOW()
       WHERE id = $9
       RETURNING id, site_id, site_number, report_number, TO_CHAR(report_date, 'YYYY-MM-DD') AS report_date,
                 workers_count, workers, work_performed, special_occurrences, created_at, updated_at`,
      [
        siteRes.rows[0].id,
        b.site_number,
        b.report_number,
        b.report_date,
        workers.length,
        JSON.stringify(workers),
        b.work_performed || '',
        b.special_occurrences || '',
        id,
      ]
    );
    if (!result.rows.length) return sendJson(res, 404, { error: 'Nie znaleziono raportu' });
    return sendJson(res, 200, result.rows[0]);
  }

  if (reportMatch && method === 'DELETE') {
    const id = Number.parseInt(reportMatch[1], 10);
    await pool.query('DELETE FROM reports WHERE id = $1', [id]);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'Nieznany endpoint API' });
}

async function serveStatic(res, pathname) {
  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, relPath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const content = await fs.readFile(fullPath);
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

function addCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
}

async function main() {
  await loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error('Brak DATABASE_URL w .env!');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

  const httpServer = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      addCorsHeaders(res);
      res.writeHead(204);
      return res.end();
    }
    addCorsHeaders(res);
    const url = new URL(req.url, `http://${req.headers.host}`);
    try {
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url, pool);
      } else {
        await serveStatic(res, url.pathname);
      }
    } catch (err) {
      console.error('Błąd serwera HTTP:', err);
      sendJson(res, 500, { error: err.message || 'Błąd wewnętrzny serwera' });
    }
  });
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SN - notes HTTP działa pod adresem: http://0.0.0.0:${PORT}`);
  });

  try {
    const httpsOptions = {
      key: await fs.readFile(path.resolve('cert', 'key.pem')),
      cert: await fs.readFile(path.resolve('cert', 'cert.pem')),
    };
    const httpsServer = https.createServer(httpsOptions, async (req, res) => {
      if (req.method === 'OPTIONS') {
        addCorsHeaders(res);
        res.writeHead(204);
        return res.end();
      }
      addCorsHeaders(res);
      const url = new URL(req.url, `https://${req.headers.host}`);
      try {
        if (url.pathname.startsWith('/api/')) {
          await handleApi(req, res, url, pool);
        } else {
          await serveStatic(res, url.pathname);
        }
      } catch (err) {
        console.error('Błąd serwera HTTPS:', err);
        sendJson(res, 500, { error: err.message || 'Błąd wewnętrzny serwera' });
      }
    });
    httpsServer.listen(3001, '0.0.0.0', () => {
      console.log('SN - notes HTTPS dostępny pod adresem: https://0.0.0.0:3001');
    });
  } catch (e) {
    console.warn('Nie udało się uruchomić HTTPS – brak certyfikatów w folderze cert/');
  }
}

main();
