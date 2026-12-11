'use strict';
// Plant Watering: a small local web server with no dependencies beyond Node.js.
// It serves the page in ./public and keeps everything you enter in ./data
// (or in the folder named by the PLANT_DATA_DIR environment variable).

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { exec } = require('child_process');

const APP_ID = 'plant-watering';
const PORT = Number(process.env.PORT) || 8765;
const HOST = '127.0.0.1'; // only this PC can reach the app
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.resolve(process.env.PLANT_DATA_DIR || path.join(__dirname, 'data'));
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const DB_FILE = path.join(DATA_DIR, 'plants-data.json');
const DB_BACKUP = path.join(DATA_DIR, 'plants-data.backup.json');
const OPEN_BROWSER = !process.argv.includes('--no-open');
const URL_TO_OPEN = `http://localhost:${PORT}/`;
const LOCAL_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.ogv': 'video/ogg', '.ogg': 'video/ogg',
};
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp'];
const VIDEO_EXT = ['.mp4', '.m4v', '.webm', '.mov', '.ogv', '.ogg'];
const TYPE_TO_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'image/avif': '.avif', 'image/bmp': '.bmp', 'video/mp4': '.mp4', 'video/webm': '.webm',
  'video/quicktime': '.mov', 'video/ogg': '.ogv',
};

// ---------------------------------------------------------------------------
// Storage: one JSON file, written atomically, with the previous copy kept.

let db = { version: 1, plants: [], posts: [] };

function loadDb() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  for (const file of [DB_FILE, DB_BACKUP]) {
    if (!fs.existsSync(file)) continue;
    try {
      // Strip a byte-order mark, which some editors (e.g. older Notepad) add when saving.
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
      db = {
        version: 1,
        plants: Array.isArray(parsed.plants) ? parsed.plants : [],
        posts: Array.isArray(parsed.posts) ? parsed.posts : [],
      };
      if (file === DB_BACKUP) console.warn('  The main data file could not be read, so the backup copy was used.');
      return;
    } catch (err) {
      console.error(`  Could not read ${file}: ${err.message}`);
    }
  }
  if (fs.existsSync(DB_FILE) || fs.existsSync(DB_BACKUP)) {
    // Never start with an empty list over data we failed to read.
    throw new Error(`Your data file exists but could not be read. Nothing was changed. Check ${DB_FILE}`);
  }
}

let writeChain = Promise.resolve();
function saveDb() {
  const snapshot = JSON.stringify(db, null, 2);
  writeChain = writeChain.then(async () => {
    const tmp = DB_FILE + '.tmp';
    await fsp.writeFile(tmp, snapshot, 'utf8');
    if (fs.existsSync(DB_FILE)) await retry(() => fsp.copyFile(DB_FILE, DB_BACKUP));
    await retry(() => fsp.rename(tmp, DB_FILE));
  });
  return writeChain;
}

async function retry(fn, tries = 5) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (err) {
      // Windows can briefly lock a file (antivirus, indexer): wait and try again.
      if (i >= tries - 1 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err;
      await new Promise((r) => setTimeout(r, 100 * (i + 1)));
    }
  }
}

// ---------------------------------------------------------------------------
// Validation helpers

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function cleanText(v, max, field) {
  if (v == null) return '';
  if (typeof v !== 'string') throw new HttpError(400, `${field} must be text`);
  if (v.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters)`);
  return v;
}

function cleanInt(v, min, max, field) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${field} must be a whole number from ${min} to ${max}`);
  return n;
}

function cleanMediaPath(p) {
  if (typeof p !== 'string' || !/^media\/[A-Za-z0-9._-]+$/.test(p)) throw new HttpError(400, 'Invalid file reference');
  if (!fs.existsSync(path.join(DATA_DIR, p))) throw new HttpError(400, 'An attached file is missing; please add it again');
  return p;
}

function plantFields(input, partial) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);
  if (!partial || has('name')) {
    const name = cleanText(input.name, 100, 'Name').trim();
    if (!name) throw new HttpError(400, 'Name is required');
    out.name = name;
  }
  if (!partial || has('intervalDays')) out.intervalDays = cleanInt(input.intervalDays, 1, 365, 'Watering interval');
  if (!partial || has('amountMl')) out.amountMl = cleanInt(input.amountMl, 1, 20000, 'Amount of water');
  if (!partial || has('lastWatered')) {
    if (!isDate(input.lastWatered)) throw new HttpError(400, 'Last watered must be a valid date');
    out.lastWatered = input.lastWatered;
  }
  if (!partial || has('notes')) out.notes = cleanText(input.notes, 5000, 'Notes');
  if (!partial || has('photo')) out.photo = input.photo ? cleanMediaPath(input.photo) : null;
  if (has('snoozedUntil')) {
    if (input.snoozedUntil !== null && !isDate(input.snoozedUntil)) throw new HttpError(400, 'Snooze date is invalid');
    out.snoozedUntil = input.snoozedUntil;
  }
  return out;
}

function postMedia(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > 50) throw new HttpError(400, 'Too many attachments (max 50)');
  return list.map((m) => {
    const p = cleanMediaPath(m && m.path);
    const ext = path.extname(p).toLowerCase();
    return { path: p, kind: VIDEO_EXT.includes(ext) ? 'video' : 'image', name: cleanText(m.name || '', 200, 'File name') };
  });
}

function newId() { return crypto.randomBytes(8).toString('hex'); }
function findPlant(id) {
  const p = db.plants.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'That pot no longer exists');
  return p;
}
function findPost(id) {
  const p = db.posts.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'That post no longer exists');
  return p;
}

// Delete media files that nothing refers to any more.
async function removeUnusedMedia(paths) {
  const used = new Set();
  for (const p of db.plants) if (p.photo) used.add(p.photo);
  for (const post of db.posts) for (const m of post.media) used.add(m.path);
  for (const p of paths) {
    if (!p || used.has(p) || !/^media\/[A-Za-z0-9._-]+$/.test(p)) continue;
    await fsp.unlink(path.join(DATA_DIR, p)).catch(() => {});
  }
}

const sortedPosts = () => [...db.posts].sort((a, b) => (b.createdAt < a.createdAt ? -1 : b.createdAt > a.createdAt ? 1 : 0));

// ---------------------------------------------------------------------------
// HTTP plumbing

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  const data = isJson ? JSON.stringify(body) : body;
  res.writeHead(status, {
    'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

async function readJson(req) {
  const chunks = [];
  // Only the app's own page sends JSON this way. Other websites cannot set this type
  // on a request to this app without the browser asking permission first, which it never gets.
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Expected JSON');
  }
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 2 * 1024 * 1024) throw new HttpError(413, 'Request too large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

async function handleUpload(req, res) {
  const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'file'));
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  let ext = path.extname(rawName).toLowerCase();
  if (!IMAGE_EXT.includes(ext) && !VIDEO_EXT.includes(ext)) ext = TYPE_TO_EXT[type] || '';
  if (!ext) throw new HttpError(415, `"${rawName}" is not a photo or video this app can show`);
  const file = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}${ext}`;
  const target = path.join(MEDIA_DIR, file);
  await fsp.mkdir(MEDIA_DIR, { recursive: true });
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(target);
    req.pipe(out);
    req.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);
  }).catch(async (err) => { await fsp.unlink(target).catch(() => {}); throw err; });
  send(res, 201, { path: `media/${file}`, kind: VIDEO_EXT.includes(ext) ? 'video' : 'image', name: rawName.slice(0, 200) });
}

async function serveFile(req, res, filePath, cacheable) {
  let stat;
  try { stat = await fsp.stat(filePath); } catch { return send(res, 404, 'Not found'); }
  if (!stat.isFile()) return send(res, 404, 'Not found');
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheable ? 'private, max-age=31536000, immutable' : 'no-cache',
  };
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range && (range[1] || range[2])) {
    // Videos need byte ranges so you can skip around in them.
    let start = range[1] ? Number(range[1]) : stat.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : stat.size - 1;
    start = Math.max(0, start); end = Math.min(end, stat.size - 1);
    if (start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

// ---------------------------------------------------------------------------
// Routes

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);
  const m = req.method;
  let match;

  // Answer only requests addressed to this PC by name, so a web page cannot reach the app
  // through a look-alike domain that points to this computer.
  if (!LOCAL_HOSTS.has(String(req.headers.host || '').toLowerCase())) throw new HttpError(403, 'Forbidden');

  if (p === '/api/ping') return send(res, 200, { app: APP_ID, dataDir: DATA_DIR });

  // Used by the installers to close the app before updating it.
  if (p === '/api/shutdown' && m === 'POST') {
    if (req.headers['x-plant-watering'] !== 'shutdown') throw new HttpError(403, 'Forbidden');
    send(res, 200, { ok: true });
    console.log('\n  Plant Watering was closed so it can be updated. You can close this window.\n');
    writeChain.finally(() => setTimeout(() => process.exit(0), 100));
    return;
  }

  // Plants
  if (p === '/api/plants' && m === 'GET') return send(res, 200, { plants: db.plants });
  if (p === '/api/plants' && m === 'POST') {
    const fields = plantFields(await readJson(req), false);
    const plant = { id: newId(), ...fields, snoozedUntil: null, createdAt: new Date().toISOString() };
    db.plants.push(plant);
    await saveDb();
    return send(res, 201, { plant });
  }
  if (p === '/api/plants/batch' && m === 'POST') {
    // Several partial updates in one go: watering, "water all", snooze and their undo.
    const body = await readJson(req);
    if (!Array.isArray(body.updates) || !body.updates.length) throw new HttpError(400, 'Nothing to update');
    const planned = body.updates.map((u) => ({ plant: findPlant(u && u.id), fields: plantFields((u && u.fields) || {}, true) }));
    for (const { plant, fields } of planned) Object.assign(plant, fields);
    await saveDb();
    return send(res, 200, { plants: planned.map((x) => x.plant) });
  }
  if ((match = /^\/api\/plants\/([a-f0-9]+)$/.exec(p))) {
    const plant = findPlant(match[1]);
    if (m === 'PATCH') {
      const oldPhoto = plant.photo;
      Object.assign(plant, plantFields(await readJson(req), true));
      await saveDb();
      if (oldPhoto && oldPhoto !== plant.photo) await removeUnusedMedia([oldPhoto]);
      return send(res, 200, { plant });
    }
    if (m === 'DELETE') {
      db.plants = db.plants.filter((x) => x !== plant);
      await saveDb();
      await removeUnusedMedia([plant.photo]);
      return send(res, 200, { ok: true });
    }
  }

  // Feed posts
  if (p === '/api/posts' && m === 'GET') {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 5, 1), 50);
    const all = sortedPosts();
    const before = url.searchParams.get('before');
    let start = 0;
    if (before) {
      const i = all.findIndex((x) => x.id === before);
      start = i >= 0 ? i + 1 : all.length;
    }
    const posts = all.slice(start, start + limit);
    return send(res, 200, { posts, hasMore: start + limit < all.length, total: all.length });
  }
  if (p === '/api/posts' && m === 'POST') {
    const body = await readJson(req);
    const text = cleanText(body.text, 20000, 'Post text').trim();
    const media = postMedia(body.media);
    if (!text && !media.length) throw new HttpError(400, 'Write something or attach a photo or video');
    const post = { id: newId(), createdAt: new Date().toISOString(), editedAt: null, text, media };
    db.posts.push(post);
    await saveDb();
    return send(res, 201, { post });
  }
  if ((match = /^\/api\/posts\/([a-f0-9]+)$/.exec(p))) {
    const post = findPost(match[1]);
    if (m === 'PATCH') {
      const body = await readJson(req);
      const text = cleanText(body.text, 20000, 'Post text').trim();
      const media = postMedia(body.media);
      if (!text && !media.length) throw new HttpError(400, 'A post needs some text or at least one photo or video');
      const removed = post.media.map((x) => x.path).filter((x) => !media.some((n) => n.path === x));
      Object.assign(post, { text, media, editedAt: new Date().toISOString() });
      await saveDb();
      await removeUnusedMedia(removed);
      return send(res, 200, { post });
    }
    if (m === 'DELETE') {
      db.posts = db.posts.filter((x) => x !== post);
      await saveDb();
      await removeUnusedMedia(post.media.map((x) => x.path));
      return send(res, 200, { ok: true });
    }
  }

  // Uploads (the browser sends the raw file; it is streamed straight to disk)
  if (p === '/api/upload' && m === 'POST') return handleUpload(req, res);
  if (p === '/api/upload' && m === 'DELETE') {
    // Clean up files uploaded for a post or pot that was then not saved.
    const target = url.searchParams.get('path');
    await removeUnusedMedia([target]);
    return send(res, 200, { ok: true });
  }

  if (p.startsWith('/api/')) throw new HttpError(404, 'Unknown request');

  // Uploaded photos and videos
  if ((match = /^\/media\/([A-Za-z0-9._-]+)$/.exec(p)) && (m === 'GET' || m === 'HEAD')) {
    return serveFile(req, res, path.join(MEDIA_DIR, match[1]), true);
  }

  // The page itself
  if (m === 'GET' || m === 'HEAD') {
    const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
    const filePath = path.resolve(PUBLIC_DIR, rel);
    if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, 'Not found');
    return serveFile(req, res, filePath, false);
  }
  send(res, 405, 'Method not allowed');
}

// ---------------------------------------------------------------------------
// Start-up

function openBrowser() {
  if (!OPEN_BROWSER) return;
  const cmd = process.platform === 'win32' ? `start "" "${URL_TO_OPEN}"`
    : process.platform === 'darwin' ? `open "${URL_TO_OPEN}"` : `xdg-open "${URL_TO_OPEN}"`;
  exec(cmd, () => {});
}

function alreadyRunning() {
  return new Promise((resolve) => {
    const req = http.get({ host: HOST, port: PORT, path: '/api/ping', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => { try { resolve(JSON.parse(body).app === APP_ID); } catch { resolve(false); } });
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function main() {
  try { loadDb(); } catch (err) {
    console.error('\n  ' + err.message + '\n');
    process.exit(1);
  }
  const server = http.createServer((req, res) => {
    route(req, res).catch((err) => {
      if (!(err instanceof HttpError)) console.error(err);
      if (!res.headersSent) send(res, err.status || 500, { error: err instanceof HttpError ? err.message : 'Something went wrong on the server' });
      else res.end();
    });
  });
  server.requestTimeout = 0; // large video uploads can take a while
  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE') {
      if (await alreadyRunning()) {
        console.log(`\n  Plant Watering is already running. Opening ${URL_TO_OPEN}\n`);
        openBrowser();
        process.exit(0);
      }
      console.error(`\n  Port ${PORT} is used by another program. Close it, or start with a different port (set PORT=8766).\n`);
      process.exit(1);
    }
    console.error(err);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    console.log('');
    console.log('  Plant Watering is running.');
    console.log(`  Open ${URL_TO_OPEN} in your browser (it should open by itself).`);
    console.log(`  Your data is saved in: ${DATA_DIR}`);
    console.log('');
    console.log('  Keep this window open while you use the app. Close it (or press Ctrl+C) to stop.');
    console.log('');
    openBrowser();
  });
}

main();
