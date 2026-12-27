#!/usr/bin/env node
// Dependency-free server: serves the static site and persists servers + POIs
// in a SQLite database (Node's built-in node:sqlite). No npm packages needed.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 8000);
const DB_PATH = process.env.POI_DB || path.join(__dirname, 'pois.db');
const ROOT = __dirname;

const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS servers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS pois (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    x REAL NOT NULL, y REAL NOT NULL, z REAL NOT NULL,
    label TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pois_server ON pois(server_id);
`);
db.exec('PRAGMA foreign_keys = ON;');

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 5_000_000) reject(new Error('body too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}
async function readJson(req, res) {
  try {
    const raw = await readBody(req);
    return { value: JSON.parse(raw) };
  } catch {
    sendJson(res, 400, { error: 'Request body is not valid JSON.' });
    return null;
  }
}

// The POI schema used by 2026-02-05-earth.json: an object with finite
// numeric x, y, z and a non-empty string label. Extra keys are ignored
// (only the four fields are stored), so files carrying extra metadata
// still conform.
function validatePoi(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'POI must be a JSON object.';
  const missing = ['x', 'y', 'z', 'label'].filter(k => !(k in p));
  if (missing.length)
    return `POI is missing required key(s): ${missing.join(', ')} (got keys: ${Object.keys(p).join(', ') || 'none'}).`;
  for (const k of ['x', 'y', 'z'])
    if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) return `POI "${k}" must be a finite number.`;
  if (typeof p.label !== 'string' || !p.label.trim()) return 'POI "label" must be a non-empty string.';
  return null;
}
function validatePoiArray(pois) {
  if (!Array.isArray(pois) || pois.length === 0) return 'POI data must be a non-empty JSON array.';
  for (let i = 0; i < pois.length; i++) {
    const err = validatePoi(pois[i]);
    if (err) return `Entry ${i}: ${err}`;
  }
  return null;
}
function serverRowToJson(r) {
  return { id: r.id, name: r.name, address: r.address, description: r.description, created_at: r.created_at };
}
function getServer(id) {
  const s = db.prepare('SELECT * FROM servers WHERE id = ?').get(id);
  if (!s) return null;
  const pois = db.prepare('SELECT x, y, z, label FROM pois WHERE server_id = ? ORDER BY id').all(id);
  return { ...serverRowToJson(s), pois };
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api','servers',...]
  if (parts[0] !== 'api' || parts[1] !== 'servers') return sendJson(res, 404, { error: 'Not found.' });

  if (parts.length === 2 && req.method === 'GET') {
    const rows = db.prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM pois p WHERE p.server_id = s.id) AS poi_count
       FROM servers s ORDER BY s.id`).all();
    return sendJson(res, 200, rows.map(r => ({ ...serverRowToJson(r), poi_count: r.poi_count })));
  }

  if (parts.length === 2 && req.method === 'POST') {
    const parsed = await readJson(req, res); if (!parsed) return;
    const { name, address, description, pois } = parsed.value || {};
    if (typeof name !== 'string' || !name.trim()) return sendJson(res, 400, { error: 'Server name is required.' });
    if (typeof address !== 'string' || !address.trim()) return sendJson(res, 400, { error: 'Server address is required.' });
    if (description !== undefined && typeof description !== 'string') return sendJson(res, 400, { error: 'Description must be a string.' });
    const err = validatePoiArray(pois);
    if (err) return sendJson(res, 400, { error: err });
    let newId;
    try {
      db.exec('BEGIN');
      try {
        newId = Number(db.prepare('INSERT INTO servers (name, address, description) VALUES (?, ?, ?)')
          .run(name.trim(), address.trim(), (description || '').trim()).lastInsertRowid);
        const insert = db.prepare('INSERT INTO pois (server_id, x, y, z, label) VALUES (?, ?, ?, ?, ?)');
        for (const p of pois) insert.run(newId, p.x, p.y, p.z, p.label.trim());
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    } catch (e) {
      return sendJson(res, 409, { error: `Could not save server: ${e.message}` });
    }
    return sendJson(res, 201, getServer(newId));
  }

  const id = Number(parts[2]);
  if (!Number.isInteger(id)) return sendJson(res, 400, { error: 'Invalid server id.' });

  if (parts.length === 3 && req.method === 'GET') {
    const s = getServer(id);
    return s ? sendJson(res, 200, s) : sendJson(res, 404, { error: 'Server not found.' });
  }
  if (parts.length === 4 && parts[3] === 'export' && req.method === 'GET') {
    const s = getServer(id);
    if (!s) return sendJson(res, 404, { error: 'Server not found.' });
    const filename = `${s.name.replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase()}-pois.json`;
    return sendJson(res, 200, s.pois, { 'Content-Disposition': `attachment; filename="${filename}"` });
  }
  if (parts.length === 4 && parts[3] === 'pois' && req.method === 'POST') {
    if (!db.prepare('SELECT 1 FROM servers WHERE id = ?').get(id))
      return sendJson(res, 404, { error: 'Server not found.' });
    const parsed = await readJson(req, res); if (!parsed) return;
    const err = validatePoi(parsed.value);
    if (err) return sendJson(res, 400, { error: err });
    const p = parsed.value;
    db.prepare('INSERT INTO pois (server_id, x, y, z, label) VALUES (?, ?, ?, ?, ?)')
      .run(id, p.x, p.y, p.z, p.label.trim());
    return sendJson(res, 201, { x: p.x, y: p.y, z: p.z, label: p.label.trim() });
  }
  return sendJson(res, 404, { error: 'Not found.' });
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serveStatic(req, res, url) {
  let file = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  if (file.includes('..') || file.startsWith('/')) { res.writeHead(403); return res.end(); }
  const full = path.join(ROOT, file);
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) handleApi(req, res, url).catch(e => sendJson(res, 500, { error: e.message }));
  else serveStatic(req, res, url);
}).listen(PORT, () => console.log(`Serving on http://localhost:${PORT} (database: ${DB_PATH})`));
