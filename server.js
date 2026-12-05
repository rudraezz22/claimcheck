'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const db = require('./db');
const { findMatches } = require('./matching');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PHOTO_BYTES = 400 * 1024;
const PHOTO_PATTERN = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;

const TYPES = new Set(['lost', 'found']);
const CATEGORIES = [
  'Bottles & Lunchboxes',
  'Bags',
  'Phones & Gadgets',
  'Keys',
  'Wallets & Cards',
  'Clothing',
  'Books & Stationery',
  'Jewellery & Accessories',
  'Other'
];

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"]
      }
    }
  })
);
app.use(express.json({ limit: '700kb' }));

/* ---------------------------------------------------------------- helpers */

const newToken = () => crypto.randomBytes(18).toString('base64url'); // 24 chars

const asText = (value) => (typeof value === 'string' ? value.trim() : '');
const asLine = (value) => asText(value).replace(/\s+/g, ' ');
const ticketFor = (id) => `LF-${String(id).padStart(4, '0')}`;

function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// What the board is allowed to know. Tokens, secret details, claims and
// messages never pass through here.
function publicItem(row) {
  return {
    id: row.id,
    ticket: ticketFor(row.id),
    type: row.type,
    name: row.name,
    category: row.category,
    location: row.location,
    event_time: row.event_time,
    description: row.description,
    display_name: row.display_name,
    status: row.status,
    created_at: row.created_at,
    returned_at: row.returned_at,
    has_photo: Boolean(row.photo),
    has_secret: Boolean(row.secret_detail),
    photo: row.photo || null
  };
}

function activeCandidates(type) {
  return db.prepare("SELECT * FROM items WHERE status = 'active' AND type != ?").all(type);
}

function matchesFor(item) {
  return findMatches(item, activeCandidates(item.type)).map((match) => ({
    ...publicItem(match.item),
    score: match.score,
    label: match.label,
    reasons: match.reasons
  }));
}

function findItemByToken(token) {
  const row = db.prepare('SELECT * FROM items WHERE manage_token = ?').get(token || '');
  if (!row || !safeEqual(row.manage_token, token)) return null; // constant-time confirm
  return row;
}

function findClaimByToken(token) {
  const claim = db
    .prepare(
      `SELECT claims.*, items.type AS item_type, items.status AS item_status
       FROM claims JOIN items ON items.id = claims.item_id
       WHERE claims.claimant_token = ?`
    )
    .get(token || '');
  if (!claim || !safeEqual(claim.claimant_token, token)) return null;
  return claim;
}

function messagesForClaim(claimId) {
  return db
    .prepare('SELECT id, claim_id, sender, body, created_at FROM messages WHERE claim_id = ? ORDER BY id ASC')
    .all(claimId);
}

function fail(res, status, error, fields) {
  return res.status(status).json(fields ? { error, fields } : { error });
}

const postLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) =>
    res.status(429).json({ error: 'Too many posts from this connection. Take a breath, then try again.' })
});

/* ------------------------------------------------------------- validation */

function validateItem(body) {
  const errors = {};
  const type = body.type;

  if (!TYPES.has(type)) errors.type = 'Pick whether you lost or found this.';

  const name = asLine(body.name);
  if (name.length < 2) errors.name = "Give it a name. 'Blue bottle' is enough.";
  else if (name.length > 80) errors.name = 'Keep the name under 80 characters.';

  const category = asLine(body.category);
  if (!CATEGORIES.includes(category)) errors.category = 'Choose the closest category.';

  const location = asLine(body.location);
  if (location.length < 2) errors.location = "Where did it happen? 'Library' works.";
  else if (location.length > 80) errors.location = 'Keep the location under 80 characters.';

  const rawTime = asText(body.event_time);
  const parsedTime = Date.parse(rawTime);
  if (!rawTime || !Number.isFinite(parsedTime)) {
    errors.event_time = 'Pick the date and time this happened.';
  } else if (parsedTime > Date.now() + 60 * 1000) {
    errors.event_time = "That date is in the future. Time travel isn't supported.";
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length < 20) errors.description = 'A few more words, please — at least 20 characters.';
  else if (description.length > 300) errors.description = "That's over 300 characters. Trim it a little.";

  const displayName = asLine(body.display_name) || 'Anonymous';
  if (displayName.length > 40) errors.display_name = 'Keep your name under 40 characters.';

  let photo = null;
  if (body.photo) {
    if (typeof body.photo !== 'string' || !PHOTO_PATTERN.test(body.photo)) {
      errors.photo = 'That photo needs to be a JPEG or PNG.';
    } else if (Buffer.byteLength(body.photo, 'utf8') > MAX_PHOTO_BYTES) {
      errors.photo = 'That photo is over 400 KB after resizing. Try a smaller one.';
    } else {
      photo = body.photo;
    }
  }

  let secretDetail = null;
  if (type === 'found' && asText(body.secret_detail)) {
    const secret = asText(body.secret_detail);
    if (secret.length > 200) errors.secret_detail = 'Keep the secret detail under 200 characters.';
    else secretDetail = secret;
  }

  return {
    errors,
    value: {
      type,
      name,
      category,
      location,
      event_time: Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : '',
      description,
      display_name: displayName,
      photo,
      secret_detail: secretDetail
    }
  };
}

function validateClaim(body, item) {
  const errors = {};
  const claimantName = asLine(body.claimant_name) || 'Anonymous';
  if (claimantName.length > 40) errors.claimant_name = 'Keep your name under 40 characters.';

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (message.length < 10) errors.message = 'Write at least 10 characters — say what you think it is.';
  else if (message.length > 500) errors.message = 'Keep it under 500 characters.';

  let secretAnswer = null;
  if (item.type === 'found' && item.secret_detail) {
    const answer = asText(body.secret_answer);
    if (answer.length < 3) errors.secret_answer = 'The poster needs this to check it is really yours.';
    else if (answer.length > 200) errors.secret_answer = 'Keep it under 200 characters.';
    else secretAnswer = answer;
  }

  return { errors, value: { claimant_name: claimantName, message, secret_answer: secretAnswer } };
}

function validateMessage(body) {
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) return { error: 'Write a message first.' };
  if (message.length > 1000) return { error: 'Keep messages under 1,000 characters.' };
  return { value: message };
}

// Simple honeypot: a hidden field real people never see.
function isBot(body) {
  return Boolean(asLine(body.website));
}

/* ------------------------------------------------------------------ routes */

app.get('/api/items', (req, res) => {
  const type = asText(req.query.type);
  const category = asText(req.query.category);
  const q = asText(req.query.q).toLowerCase();

  let rows = db.prepare("SELECT * FROM items WHERE status = 'active' ORDER BY created_at DESC, id DESC LIMIT 200").all();
  if (TYPES.has(type)) rows = rows.filter((row) => row.type === type);
  if (category) rows = rows.filter((row) => row.category === category);
  if (q) {
    const words = q.split(/\s+/).filter(Boolean);
    rows = rows.filter((row) => {
      const haystack = `${row.name} ${row.description} ${row.location} ${row.category}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }

  res.json({ items: rows.map(publicItem) });
});

app.get('/api/stats', (req, res) => {
  const open = db.prepare("SELECT COUNT(*) AS n FROM items WHERE status = 'active'").get().n;
  const returned = db.prepare("SELECT COUNT(*) AS n FROM items WHERE status = 'returned'").get().n;
  res.json({ open, returned });
});

app.get('/api/items/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, 'That ticket number looks wrong.');
  const row = db.prepare("SELECT * FROM items WHERE id = ? AND status != 'deleted'").get(id);
  if (!row) return fail(res, 404, "That ticket isn't on the board anymore.");
  res.json({
    item: publicItem(row),
    matches: row.status === 'active' ? matchesFor(row) : []
  });
});

app.post('/api/items', postLimiter, (req, res) => {
  if (isBot(req.body)) return fail(res, 400, 'Something went wrong. Try that again.');

  const { errors, value } = validateItem(req.body || {});
  if (Object.keys(errors).length) {
    return fail(res, 400, 'A couple of things need another look.', errors);
  }

  const createdAt = new Date().toISOString();
  const manageToken = newToken();

  const info = db
    .prepare(
      `INSERT INTO items
         (type, name, category, location, event_time, description, photo, secret_detail,
          display_name, status, manage_token, created_at, returned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, NULL)`
    )
    .run(
      value.type,
      value.name,
      value.category,
      value.location,
      value.event_time,
      value.description,
      value.photo,
      value.secret_detail,
      value.display_name,
      manageToken,
      createdAt
    );

  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({
    id: row.id,
    ticket: ticketFor(row.id),
    manage_token: manageToken,
    matches: matchesFor(row)
  });
});

app.post('/api/items/:id/claims', postLimiter, (req, res) => {
  if (isBot(req.body)) return fail(res, 400, 'Something went wrong. Try that again.');

  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return fail(res, 400, 'That ticket number looks wrong.');

  const item = db.prepare("SELECT * FROM items WHERE id = ? AND status != 'deleted'").get(id);
  if (!item) return fail(res, 404, "That ticket isn't on the board anymore.");
  if (item.status !== 'active') return fail(res, 409, 'This ticket is closed — the item made it home.');

  const { errors, value } = validateClaim(req.body || {}, item);
  if (Object.keys(errors).length) {
    return fail(res, 400, 'A couple of things need another look.', errors);
  }

  const claimantToken = newToken();
  const createdAt = new Date().toISOString();

  const createClaim = db.transaction(() => {
    const claim = db
      .prepare('INSERT INTO claims (item_id, claimant_name, secret_answer, claimant_token, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, value.claimant_name, value.secret_answer, claimantToken, createdAt);
    db.prepare('INSERT INTO messages (claim_id, sender, body, created_at) VALUES (?, ?, ?, ?)').run(
      claim.lastInsertRowid,
      'claimant',
      value.message,
      createdAt
    );
    return claim.lastInsertRowid;
  });

  const claimId = createClaim();
  res.status(201).json({ claimant_token: claimantToken, claim_id: claimId });
});

// Poster-only: the item comes back with its secret detail, its claims and messages.
app.get('/api/manage/:token', (req, res) => {
  const item = findItemByToken(req.params.token);
  if (!item) return fail(res, 404, "That manage link doesn't open anything. Check you copied all of it.");
  if (item.status === 'deleted') return fail(res, 404, 'That post was deleted.');

  const claims = db
    .prepare('SELECT id, claimant_name, secret_answer, created_at FROM claims WHERE item_id = ? ORDER BY created_at DESC')
    .all(item.id)
    .map((claim) => ({ ...claim, messages: messagesForClaim(claim.id) }));

  res.json({
    item: {
      ...publicItem(item),
      secret_detail: item.secret_detail
    },
    claims,
    matches: item.status === 'active' ? matchesFor(item) : []
  });
});

app.post('/api/manage/:token/claims/:claimId/messages', postLimiter, (req, res) => {
  const item = findItemByToken(req.params.token);
  if (!item) return fail(res, 404, "That manage link doesn't open anything.");
  if (item.status !== 'active') return fail(res, 409, 'This ticket is closed.');

  const claimId = Number(req.params.claimId);
  const claim = db.prepare('SELECT * FROM claims WHERE id = ? AND item_id = ?').get(claimId, item.id);
  if (!claim) return fail(res, 404, "That claim isn't on this ticket.");

  const { error, value } = validateMessage(req.body || {});
  if (error) return fail(res, 400, error, { message: error });

  const createdAt = new Date().toISOString();
  const info = db
    .prepare('INSERT INTO messages (claim_id, sender, body, created_at) VALUES (?, ?, ?, ?)')
    .run(claim.id, 'poster', value, createdAt);

  res.status(201).json({
    message: db.prepare('SELECT id, claim_id, sender, body, created_at FROM messages WHERE id = ?').get(info.lastInsertRowid)
  });
});

app.patch('/api/manage/:token/return', (req, res) => {
  const item = findItemByToken(req.params.token);
  if (!item) return fail(res, 404, "That manage link doesn't open anything.");
  if (item.status === 'deleted') return fail(res, 404, 'That post was deleted.');

  if (item.status !== 'returned') {
    db.prepare("UPDATE items SET status = 'returned', returned_at = ? WHERE id = ?").run(new Date().toISOString(), item.id);
  }
  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(item.id);
  res.json({ item: publicItem(row) });
});

app.delete('/api/manage/:token', (req, res) => {
  const item = findItemByToken(req.params.token);
  if (!item) return fail(res, 404, "That manage link doesn't open anything.");
  db.prepare("UPDATE items SET status = 'deleted' WHERE id = ?").run(item.id);
  res.json({ deleted: true });
});

// Claimant-only: their own thread, never the poster's identity or other claims.
app.get('/api/thread/:claimantToken', (req, res) => {
  const claim = findClaimByToken(req.params.claimantToken);
  if (!claim) return fail(res, 404, "That link doesn't open anything. Check you copied all of it.");

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(claim.item_id);
  if (!item || item.status === 'deleted') return fail(res, 404, 'This post was deleted.');

  res.json({
    item: publicItem(item),
    claim: { claimant_name: claim.claimant_name, created_at: claim.created_at },
    messages: messagesForClaim(claim.id),
    closed: item.status !== 'active'
  });
});

app.post('/api/thread/:claimantToken/messages', postLimiter, (req, res) => {
  const claim = findClaimByToken(req.params.claimantToken);
  if (!claim) return fail(res, 404, "That link doesn't open anything.");
  if (claim.item_status !== 'active') return fail(res, 409, 'This ticket is closed.');

  const { error, value } = validateMessage(req.body || {});
  if (error) return fail(res, 400, error, { message: error });

  const createdAt = new Date().toISOString();
  const info = db
    .prepare('INSERT INTO messages (claim_id, sender, body, created_at) VALUES (?, ?, ?, ?)')
    .run(claim.id, 'claimant', value, createdAt);

  res.status(201).json({
    message: db.prepare('SELECT id, claim_id, sender, body, created_at FROM messages WHERE id = ?').get(info.lastInsertRowid)
  });
});

app.use('/api', (req, res) => fail(res, 404, 'No such endpoint.'));

/* ----------------------------------------------------- static files + errors */

app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// Anything not API-ish and not a file gets the app shell; the router is hash-based.
app.use((req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return fail(res, 413, 'That request was too large. Try a smaller photo.');
  }
  if (err.type === 'entity.parse.failed') {
    return fail(res, 400, "That didn't look like valid JSON.");
  }
  console.error(err);
  return fail(res, 500, 'Something broke on our side. Try again in a moment.');
});

app.listen(PORT, () => {
  console.log(`Claimcheck running at http://localhost:${PORT}`);
});
