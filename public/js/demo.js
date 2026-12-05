// Browser-only demo store for the static GitHub Pages build.
// The real app uses the Express + SQLite API; on Pages there is no server, so
// the same UI runs against localStorage. Tokens are simulated client-side.

const KEY = 'claimcheck_demo_v1';
const TICKET = (id) => `LF-${String(id).padStart(4, '0')}`;
const HOUR = 3600 * 1000;

export const isStaticDemo = () =>
  /(^|\.)github\.io$/i.test(location.hostname) ||
  location.protocol === 'file:' ||
  new URLSearchParams(location.search).has('demo');

function token() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const ago = (hours) => new Date(Date.now() - hours * HOUR).toISOString();

function seedItems() {
  return [
    ['lost', 'Blue steel water bottle', 'Bottles & Lunchboxes', 'Library', ago(5), 'Blue steel bottle, small dent near the bottom. There is a white sticker on the lid. I left it somewhere in the library during third period.', null, 'Ishaan'],
    ['found', 'Blue bottle with sticker', 'Bottles & Lunchboxes', 'Library reading room', ago(2), 'Blue metal bottle with a white sticker on the lid. Found on a table in the library reading room after lunch. It is with the librarian for now.', "Name 'ARYA' scratched under the base", 'Noor'],
    ['lost', 'Black school backpack', 'Bags', 'Playground', ago(27), 'Black school backpack with a broken left strap. My maths worksheet and a grey pencil case are inside. Last seen near the basketball court.', null, 'Anonymous'],
    ['found', 'House keys with a red tag', 'Keys', 'Bus stop', ago(1.5), 'Two keys on a ring with a red plastic tag. Found on the bench at the bus stop outside the school gate.', 'The red tag has a small crack on one edge', 'Meera'],
    ['lost', 'Casio calculator', 'Books & Stationery', 'Classroom block', ago(9), 'Casio fx-82MS calculator. My name is written on the back in blue marker. It went missing after the maths test.', null, 'Dev'],
    ['found', 'Grey hoodie', 'Clothing', 'Playground', ago(30), 'Plain grey hoodie, size M, left on the bench near the basketball court. Clean, no name inside.', 'There is a bus ticket in the front pocket', 'Anonymous'],
    ['lost', 'Black smartphone', 'Phones & Gadgets', 'Canteen', ago(3), 'Black phone in a clear case. The screen has a cracked corner and the lock screen is a photo of a dog.', null, 'Anonymous'],
    ['found', 'Silver folding umbrella', 'Other', 'School gate', ago(6), 'Silver folding umbrella with a black handle, left by the school gate after the rain. Keeping it in the office.', null, 'Ayaan'],
    ['lost', 'Blue lunchbox', 'Bottles & Lunchboxes', 'Canteen', ago(20), 'Blue lunchbox with a star sticker inside the lid. I think I left it on the corner table in the canteen.', null, 'Zoya'],
    ['found', 'Brown leather wallet', 'Wallets & Cards', 'Market', ago(48), 'Brown leather wallet with a bus pass inside. Handed back to its owner at the school office on the same afternoon.', 'Bus pass in the front flap', 'Office']
  ].map(([type, name, category, location, event_time, description, secret_detail, display_name], index) => ({
    id: index + 1,
    type,
    name,
    category,
    location,
    event_time,
    description,
    secret_detail,
    display_name,
    status: index === 9 ? 'returned' : 'active',
    created_at: event_time,
    returned_at: index === 9 ? ago(40) : null,
    photo: null,
    manage_token: token()
  }));
}

function seedDb() {
  return { items: seedItems(), claims: [], nextItem: 11, nextClaim: 1 };
}

let db = null;

function load() {
  if (db) return db;
  try {
    const raw = localStorage.getItem(KEY);
    db = raw ? JSON.parse(raw) : seedDb();
  } catch {
    db = seedDb();
  }
  return db;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full: keep the in-memory session */
  }
}

const publicItem = (item) => ({
  ...item,
  ticket: TICKET(item.id),
  has_photo: Boolean(item.photo),
  has_secret: Boolean(item.secret_detail),
  manage_token: undefined,
  secret_detail: undefined
});

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

function error(message, status = 400, fields) {
  const err = new Error(message);
  err.status = status;
  err.fields = fields;
  return err;
}

/* ------------------------------------------------------------------ matches */

const COLOURS = new Set(['blue', 'red', 'black', 'white', 'green', 'yellow', 'pink', 'grey', 'gray', 'brown', 'purple', 'orange', 'silver', 'gold', 'navy']);
const SYNONYMS = {
  bottle: 'bottle', flask: 'bottle', tumbler: 'bottle', thermos: 'bottle', sipper: 'bottle',
  bag: 'bag', backpack: 'bag', schoolbag: 'bag', rucksack: 'bag',
  phone: 'phone', mobile: 'phone', smartphone: 'phone', cellphone: 'phone',
  glasses: 'glasses', specs: 'glasses', spectacles: 'glasses', spec: 'glasses',
  wallet: 'wallet', purse: 'wallet', pouch: 'wallet',
  jacket: 'jacket', hoodie: 'jacket', sweater: 'jacket', coat: 'jacket',
  lunchbox: 'lunchbox', tiffin: 'lunchbox', umbrella: 'umbrella', brolly: 'umbrella',
  keys: 'keys', keychain: 'keys', keyring: 'keys', key: 'keys', gray: 'grey'
};
const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'with', 'without', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'my', 'your', 'our', 'his', 'her', 'their', 'it', 'its', 'is', 'was', 'were', 'are', 'be', 'been', 'being', 'i', 'we', 'they', 'he', 'she', 'this', 'that', 'these', 'those', 'some', 'any', 'near', 'nearby', 'after', 'before', 'during', 'left', 'found', 'lost', 'about', 'into', 'over', 'under', 'again', 'also', 'very', 'just', 'got', 'have', 'has', 'had', 'there', 'where', 'when', 'which', 'who', 'whom', 'not', 'no', 'yes', 'me', 'us', 'them', 'if', 'so', 'as', 'by', 'up', 'out', 'off', 'one', 'two', 'three', 'kept', 'think', 'maybe', 'someone', 'somewhere', 'something', 'please', 'missing', 'belongs', 'belong', 'dropped', 'picked', 'anyone', 'anybody', 'return', 'contact', 'thanks', 'thank', 'really', 'still', 'here', 'now', 'can', 'could', 'will']);

function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP.has(word))
    .map((word) => SYNONYMS[word] || word);
}

function weights(item) {
  const map = new Map();
  for (const word of tokens(`${item.name} ${item.description}`)) {
    map.set(word, Math.max(map.get(word) || 1, COLOURS.has(word) ? 2 : 1));
  }
  return map;
}

function scorePair(a, b) {
  if (a.type === b.type) return null;
  if (a.category !== b.category && a.category !== 'Other' && b.category !== 'Other') return null;

  const wa = weights(a);
  const wb = weights(b);
  const all = new Set([...wa.keys(), ...wb.keys()]);
  let hit = 0;
  let union = 0;
  let totalA = 0;
  let totalB = 0;
  for (const word of all) {
    const weight = Math.max(wa.get(word) || 1, wb.get(word) || 1);
    if (wa.has(word)) totalA += weight;
    if (wb.has(word)) totalB += weight;
    if (wa.has(word) && wb.has(word)) hit += weight;
    union += weight;
  }
  const shared = [...all].filter((word) => wa.has(word) && wb.has(word));
  const similarity = hit && union ? 0.7 * (hit / union) + 0.3 * (hit / Math.min(totalA, totalB)) : 0;

  const la = a.location.toLowerCase();
  const lb = b.location.toLowerCase();
  const area = la === lb ? la : la.includes(lb) ? lb : lb.includes(la) ? la : '';
  const near = area || tokens(la).find((word) => tokens(lb).includes(word));

  const lost = a.type === 'lost' ? a : b;
  const found = a.type === 'found' ? a : b;
  const hours = (Date.parse(found.event_time) - Date.parse(lost.event_time)) / HOUR;
  const timePoints = hours < -24 || hours >= 168 ? 0 : hours <= 24 ? 15 : 15 * (1 - (hours - 24) / 144);

  let score = (a.category === b.category ? 20 : 5) + similarity * 45 + (la === lb || area ? 20 : near ? 12 : 0) + timePoints;
  score = Math.max(0, Math.min(100, Math.round(score)));
  if (score < 40) return null;

  const colours = shared.filter((word) => COLOURS.has(word));
  const nouns = shared.filter((word) => !COLOURS.has(word) && word.length >= 4).slice(0, 2);
  const reasons = [];
  if (colours.length === 1) reasons.push(`Both are ${colours[0]}`);
  if (colours.length > 1) reasons.push(`Both are ${colours.slice(0, 2).join(' and ')}`);
  if (a.category === b.category) reasons.push(`Same category: ${a.category}`);
  if (nouns.length) reasons.push(`Both mention ${nouns.join(' and ')}`);
  if (la === lb) reasons.push(`Both at the ${b.location}`);
  else if (area) reasons.push(`Both near the ${area}`);
  else if (near) reasons.push(`Both mention ${near}`);
  if (hours >= 0 && hours < 24) {
    const gap = Math.max(1, Math.round(hours));
    reasons.push(`Found ${gap} hour${gap === 1 ? '' : 's'} after it was lost`);
  } else if (hours >= 24) {
    const days = Math.round(hours / 24);
    reasons.push(`Found ${days} day${days === 1 ? '' : 's'} after it was lost`);
  } else if (hours >= -24) {
    reasons.push('Found around the time it was lost');
  }

  const label = score >= 75 ? 'STRONG' : score >= 55 ? 'LIKELY' : 'POSSIBLE';
  return { item: b, score, label, reasons: reasons.slice(0, 5) };
}

function matchesFor(item) {
  if (item.status !== 'active') return [];
  return loadItems()
    .filter((candidate) => candidate.status === 'active' && candidate.id !== item.id && candidate.type !== item.type)
    .map((candidate) => scorePair(item, candidate))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.item.id - b.item.id)
    .slice(0, 3)
    .map((match) => ({ ...publicItem(match.item), score: match.score, label: match.label, reasons: match.reasons }));
}

const loadItems = () => load().items;

/* ------------------------------------------------------------------- routes */

function itemOr404(id) {
  const item = load().items.find((row) => row.id === Number(id));
  if (!item || item.status === 'deleted') throw error("That ticket isn't on the board anymore.", 404);
  return item;
}

function byToken(tokenValue) {
  const item = load().items.find((row) => row.manage_token === tokenValue);
  if (!item || item.status === 'deleted') throw error("That manage link doesn't open anything.", 404);
  return item;
}

function claimByToken(tokenValue) {
  const claim = load().claims.find((row) => row.claimant_token === tokenValue);
  if (!claim) throw error("That link doesn't open anything. Check you copied all of it.", 404);
  const item = itemOr404(claim.item_id);
  return { claim, item };
}

function handle(method, path, body) {
  const url = new URL(path, location.origin);
  const parts = url.pathname.split('/').filter(Boolean);
  const data = load();

  if (method === 'GET' && url.pathname === '/api/stats') {
    return { open: data.items.filter((i) => i.status === 'active').length, returned: data.items.filter((i) => i.status === 'returned').length };
  }

  if (method === 'GET' && url.pathname === '/api/items') {
    let items = data.items.filter((i) => i.status === 'active').sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
    const type = url.searchParams.get('type');
    const category = url.searchParams.get('category');
    const q = (url.searchParams.get('q') || '').toLowerCase();
    if (type) items = items.filter((i) => i.type === type);
    if (category) items = items.filter((i) => i.category === category);
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      items = items.filter((i) => words.every((word) => `${i.name} ${i.description} ${i.location} ${i.category}`.toLowerCase().includes(word)));
    }
    return { items: items.map(publicItem) };
  }

  if (method === 'POST' && url.pathname === '/api/items') {
    if (body.website) throw error('Something went wrong. Try that again.');
    const name = clean(body.name);
    if (name.length < 2) throw error('A couple of things need another look.', 400, { name: "Give it a name. 'Blue bottle' is enough." });
    const created = {
      id: data.nextItem++,
      type: body.type === 'found' ? 'found' : 'lost',
      name,
      category: clean(body.category),
      location: clean(body.location),
      event_time: body.event_time,
      description: clean(body.description),
      photo: body.photo || null,
      secret_detail: body.type === 'found' && body.secret_detail ? clean(body.secret_detail) : null,
      display_name: clean(body.display_name) || 'Anonymous',
      status: 'active',
      created_at: new Date().toISOString(),
      returned_at: null,
      manage_token: token()
    };
    data.items.unshift(created);
    save();
    return { id: created.id, ticket: TICKET(created.id), manage_token: created.manage_token, matches: matchesFor(created) };
  }

  if (method === 'GET' && parts[1] === 'items' && parts[2] && parts.length === 3) {
    const item = itemOr404(parts[2]);
    return { item: publicItem(item), matches: matchesFor(item) };
  }

  if (method === 'POST' && parts[1] === 'items' && parts[3] === 'claims') {
    const item = itemOr404(parts[2]);
    if (item.status !== 'active') throw error('This ticket is closed — the item made it home.', 409);
    const message = clean(body.message);
    if (message.length < 10) throw error('A couple of things need another look.', 400, { message: 'Write at least 10 characters — say what you think it is.' });
    if (item.type === 'found' && item.secret_detail && clean(body.secret_answer).length < 3) {
      throw error('A couple of things need another look.', 400, { secret_answer: 'The poster needs this to check it is really yours.' });
    }
    const claim = {
      id: data.nextClaim++,
      item_id: item.id,
      claimant_name: clean(body.claimant_name) || 'Anonymous',
      secret_answer: item.secret_detail ? clean(body.secret_answer) : null,
      claimant_token: token(),
      created_at: new Date().toISOString(),
      messages: []
    };
    claim.messages.push({ id: 1, claim_id: claim.id, sender: 'claimant', body: message, created_at: claim.created_at });
    data.claims.push(claim);
    save();
    return { claimant_token: claim.claimant_token, claim_id: claim.id };
  }

  if (method === 'GET' && parts[1] === 'manage' && parts[2]) {
    const item = byToken(parts[2]);
    const claims = data.claims
      .filter((claim) => claim.item_id === item.id)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map(({ claimant_token, ...rest }) => rest);
    return { item: { ...publicItem(item), secret_detail: item.secret_detail }, claims, matches: matchesFor(item) };
  }

  if (method === 'POST' && parts[1] === 'manage' && parts[3] === 'claims' && parts[5] === 'messages') {
    const item = byToken(parts[2]);
    if (item.status !== 'active') throw error('This ticket is closed.', 409);
    const claim = data.claims.find((row) => row.id === Number(parts[4]) && row.item_id === item.id);
    if (!claim) throw error("That claim isn't on this ticket.", 404);
    const message = clean(body.message);
    if (!message) throw error('Write a message first.');
    const row = { id: claim.messages.length + 1, claim_id: claim.id, sender: 'poster', body: message, created_at: new Date().toISOString() };
    claim.messages.push(row);
    save();
    return { message: row };
  }

  if (method === 'PATCH' && parts[1] === 'manage' && parts[3] === 'return') {
    const item = byToken(parts[2]);
    if (item.status !== 'returned') {
      item.status = 'returned';
      item.returned_at = new Date().toISOString();
      save();
    }
    return { item: publicItem(item) };
  }

  if (method === 'DELETE' && parts[1] === 'manage' && parts[2]) {
    const item = byToken(parts[2]);
    item.status = 'deleted';
    save();
    return { deleted: true };
  }

  if (method === 'GET' && parts[1] === 'thread' && parts[2]) {
    const { claim, item } = claimByToken(parts[2]);
    return {
      item: publicItem(item),
      claim: { claimant_name: claim.claimant_name, created_at: claim.created_at },
      messages: claim.messages,
      closed: item.status !== 'active'
    };
  }

  if (method === 'POST' && parts[1] === 'thread' && parts[2] && parts[3] === 'messages') {
    const { claim, item } = claimByToken(parts[2]);
    if (item.status !== 'active') throw error('This ticket is closed.', 409);
    const message = clean(body.message);
    if (!message) throw error('Write a message first.');
    const row = { id: claim.messages.length + 1, claim_id: claim.id, sender: 'claimant', body: message, created_at: new Date().toISOString() };
    claim.messages.push(row);
    save();
    return { message: row };
  }

  throw error('No such endpoint.', 404);
}

export function demoRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(handle(method, path, body || {}));
      } catch (err) {
        reject(err);
      }
    }, 80);
  });
}
