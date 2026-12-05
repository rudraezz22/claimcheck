'use strict';

/**
 * Claimcheck matching, offline and deterministic.
 *
 * Two halves of the same ticket rarely use the same words, so this compares
 * weighted word overlap (colours count double), category, location and the gap
 * between the two events. No network, no model, no secret_detail.
 */

const CATEGORY_SAME = 20;
const CATEGORY_OTHER = 5;
const TEXT_POINTS = 45;
const LOCATION_SAME = 20;
const LOCATION_PARTIAL = 12;
const TIME_POINTS = 15;
const MIN_SCORE = 40;

const COLOURS = new Set([
  'blue', 'red', 'black', 'white', 'green', 'yellow',
  'pink', 'grey', 'brown', 'purple', 'orange', 'silver', 'gold', 'navy'
]);

// Small synonym map: one canonical token per family of words.
const SYNONYMS = {
  bottle: 'bottle', flask: 'bottle', tumbler: 'bottle', thermos: 'bottle', sipper: 'bottle',
  bag: 'bag', backpack: 'bag', schoolbag: 'bag', rucksack: 'bag',
  phone: 'phone', mobile: 'phone', smartphone: 'phone', cellphone: 'phone',
  glasses: 'glasses', specs: 'glasses', spectacles: 'glasses', spec: 'glasses',
  wallet: 'wallet', purse: 'wallet', pouch: 'wallet',
  jacket: 'jacket', hoodie: 'jacket', sweater: 'jacket', coat: 'jacket',
  earbuds: 'earbuds', earphones: 'earbuds', airpods: 'earbuds', headphones: 'earbuds',
  lunchbox: 'lunchbox', tiffin: 'lunchbox',
  umbrella: 'umbrella', brolly: 'umbrella',
  keys: 'keys', keychain: 'keys', keyring: 'keys', key: 'keys',
  gray: 'grey'
};

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'with', 'without', 'of', 'in', 'on', 'at', 'to',
  'for', 'from', 'my', 'your', 'our', 'his', 'her', 'their', 'it', 'its', 'is', 'was',
  'were', 'are', 'be', 'been', 'being', 'i', 'we', 'they', 'he', 'she', 'this', 'that',
  'these', 'those', 'some', 'any', 'near', 'nearby', 'after', 'before', 'during', 'left',
  'found', 'lost', 'about', 'into', 'over', 'under', 'again', 'also', 'very', 'just',
  'got', 'have', 'has', 'had', 'there', 'where', 'when', 'which', 'who', 'whom', 'not',
  'no', 'yes', 'me', 'us', 'them', 'if', 'so', 'as', 'by', 'up', 'out', 'off', 'one',
  'two', 'three', 'kept', 'think', 'maybe', 'someone', 'somewhere', 'something', 'please',
  'missing', 'belongs', 'belong', 'dropped', 'picked', 'anyone', 'anybody', 'return',
  'contact', 'thanks', 'thank', 'really', 'still', 'here', 'now', 'can', 'could', 'will'
]);

function wordsOf(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function stem(word) {
  if (SYNONYMS[word]) return SYNONYMS[word];
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

function tokenize(text) {
  return wordsOf(text)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map(stem);
}

// A capitalised word that does not open a sentence reads like a brand ("Casio", "Nike").
function brandTokens(text) {
  const raw = String(text || '');
  const found = new Set();
  const pattern = /\b[A-Z][A-Za-z0-9]{1,}\b/g;
  let match;
  while ((match = pattern.exec(raw)) !== null) {
    const before = raw.slice(0, match.index).trimEnd();
    const opensSentence = before === '' || /[.!?]$/.test(before);
    if (!opensSentence) found.add(stem(match[0].toLowerCase()));
  }
  return found;
}

// token -> weight for one item: colours 2x, brand-ish words 1.5x.
function weightsOf(item) {
  const text = `${item.name || ''} ${item.description || ''}`;
  const brands = brandTokens(`${item.name || ''}. ${item.description || ''}`.replace(/^\.\s*/, ''));
  const weights = new Map();
  for (const token of tokenize(text)) {
    let weight = 1;
    if (COLOURS.has(token)) weight = 2;
    else if (brands.has(token)) weight = 1.5;
    weights.set(token, Math.max(weights.get(token) || 0, weight));
  }
  return weights;
}

function scoreText(a, b) {
  const wa = weightsOf(a);
  const wb = weightsOf(b);
  const tokens = new Set([...wa.keys(), ...wb.keys()]);
  let intersection = 0;
  let union = 0;
  let totalA = 0;
  let totalB = 0;

  for (const token of tokens) {
    const weight = Math.max(wa.get(token) || 1, wb.get(token) || 1);
    const inA = wa.has(token);
    const inB = wb.has(token);
    if (inA) totalA += weight;
    if (inB) totalB += weight;
    if (inA && inB) intersection += weight;
    union += weight;
  }

  if (!intersection || !union) return { points: 0, jaccard: 0, shared: [] };

  const jaccard = intersection / union;
  // Blend in containment so one long, chatty description doesn't sink a good match.
  const containment = intersection / Math.min(totalA, totalB);
  const similarity = 0.7 * jaccard + 0.3 * containment;
  const shared = [...tokens].filter((token) => wa.has(token) && wb.has(token));

  return { points: TEXT_POINTS * Math.min(1, similarity), jaccard, shared };
}

function scoreLocation(a, b) {
  const la = String(a.location || '').toLowerCase().trim();
  const lb = String(b.location || '').toLowerCase().trim();
  if (!la || !lb) return { points: 0, kind: 'none' };

  if (la === lb) return { points: LOCATION_SAME, kind: 'same' };
  if (la.includes(lb) || lb.includes(la)) {
    return { points: LOCATION_SAME, kind: 'near', area: la.length <= lb.length ? la : lb };
  }

  const ta = new Set(tokenize(la));
  const tb = new Set(tokenize(lb));
  const shared = [...ta].filter((token) => tb.has(token));
  if (shared.length) return { points: LOCATION_PARTIAL, kind: 'partial', area: shared[0] };
  return { points: 0, kind: 'none' };
}

// The found report should sit just after the lost one. More than a day before
// it is impossible; after that, points decay from 24 hours out to a week.
function scoreTime(lost, found) {
  const lostAt = Date.parse(lost.event_time);
  const foundAt = Date.parse(found.event_time);
  if (!Number.isFinite(lostAt) || !Number.isFinite(foundAt)) return { points: 0, hours: null };

  const hours = (foundAt - lostAt) / 36e5;
  if (hours < -24) return { points: 0, hours };
  if (hours <= 24) return { points: TIME_POINTS, hours };
  if (hours >= 168) return { points: 0, hours };
  return { points: TIME_POINTS * (1 - (hours - 24) / 144), hours };
}

function formatGap(hours) {
  if (hours < 1) return 'within the hour';
  if (hours < 24) {
    const rounded = Math.round(hours);
    return `${rounded} hour${rounded === 1 ? '' : 's'}`;
  }
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}

function labelFor(score) {
  if (score >= 75) return 'STRONG';
  if (score >= 55) return 'LIKELY';
  return 'POSSIBLE';
}

function buildReasons(a, b, parts) {
  const reasons = [];

  const colours = parts.text.shared.filter((token) => COLOURS.has(token));
  if (colours.length === 1) reasons.push(`Both are ${colours[0]}`);
  else if (colours.length === 2) reasons.push(`Both are ${colours[0]} and ${colours[1]}`);
  else if (colours.length > 2) reasons.push(`Both share ${colours.slice(0, 3).join(', ')}`);

  if (a.category === b.category) reasons.push(`Same category: ${a.category}`);
  else if (a.category === 'Other' || b.category === 'Other') {
    reasons.push(`One is filed under Other, the other under ${a.category === 'Other' ? b.category : a.category}`);
  }

  const nouns = parts.text.shared
    .filter((token) => !COLOURS.has(token) && token.length >= 4)
    .slice(0, 2);
  if (nouns.length) reasons.push(`Both mention ${nouns.join(' and ')}`);

  if (parts.location.kind === 'same') reasons.push(`Both at the ${b.location}`);
  else if (parts.location.kind === 'near') reasons.push(`Both near the ${parts.location.area}`);
  else if (parts.location.kind === 'partial') reasons.push(`Both mention ${parts.location.area}`);

  if (parts.time.hours !== null) {
    if (parts.time.hours <= 0 && parts.time.hours >= -24) {
      reasons.push('Found around the time it was lost');
    } else if (parts.time.hours > 0 && parts.time.hours < 24) {
      reasons.push(`Found ${formatGap(parts.time.hours)} after it was lost`);
    } else if (parts.time.hours >= 24) {
      reasons.push(`Found ${formatGap(parts.time.hours)} after it was lost`);
    }
  }

  return reasons.slice(0, 5);
}

/**
 * Score one pair. Returns null when the categories rule the pair out.
 * `a` and `b` are plain item objects (type, name, category, location, event_time, description).
 */
function scorePair(a, b) {
  if (!a || !b || a.type === b.type) return null;
  if (a.category !== b.category && a.category !== 'Other' && b.category !== 'Other') return null;

  const lost = a.type === 'lost' ? a : b;
  const found = a.type === 'found' ? a : b;

  const categoryPoints = a.category === b.category ? CATEGORY_SAME : CATEGORY_OTHER;
  const text = scoreText(a, b);
  const location = scoreLocation(a, b);
  const time = scoreTime(lost, found);

  const raw = categoryPoints + text.points + location.points + time.points;
  const score = Math.max(0, Math.min(100, Math.round(raw)));

  return {
    item: b,
    score,
    label: labelFor(score),
    reasons: buildReasons(a, b, { text, location, time })
  };
}

// Only active items of the opposite type, best three, no weak noise.
function findMatches(item, candidates) {
  if (!item) return [];
  return (candidates || [])
    .filter((candidate) => candidate && candidate.id !== item.id)
    .filter((candidate) => (candidate.status || 'active') === 'active')
    .filter((candidate) => candidate.type !== item.type)
    .map((candidate) => scorePair(item, candidate))
    .filter((match) => match && match.score >= MIN_SCORE)
    .sort((left, right) => right.score - left.score || left.item.id - right.item.id)
    .slice(0, 3);
}

module.exports = { findMatches, scorePair, tokenize, scoreText, scoreLocation, scoreTime };

/* ---------------------------------------------------------------------------
 * Six checks you can run with `node matching.js`. They cover the demo pair,
 * category gating, colour weighting, location words and the time window.
 * ------------------------------------------------------------------------- */
if (require.main === module) {
  const assert = require('assert');
  const { demoItems } = require('./seed');

  const hour = 3600 * 1000;
  const at = (offsetHours) => new Date(Date.now() + offsetHours * hour).toISOString();
  const base = {
    status: 'active',
    category: 'Bottles & Lunchboxes',
    location: 'Library',
    display_name: 'Anonymous'
  };
  const lostBottle = {
    ...base,
    id: 1,
    type: 'lost',
    name: 'Blue steel water bottle',
    description: 'Blue steel bottle with a white sticker on the lid, small dent at the bottom',
    event_time: at(-5)
  };
  const foundBottle = {
    ...base,
    id: 2,
    type: 'found',
    name: 'Blue bottle with sticker',
    description: 'Blue metal bottle, white sticker on the lid',
    location: 'Library reading room',
    event_time: at(-2)
  };

  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });

  test('the seeded blue-bottle pair is a STRONG match', () => {
    const [lost, found] = demoItems();
    const matches = findMatches(lost, [lost, { ...found, id: 2 }]);
    assert.strictEqual(matches.length, 1);
    assert.strictEqual(matches[0].label, 'STRONG', `got ${matches[0].score} (${matches[0].label})`);
    assert.ok(matches[0].reasons.some((reason) => /blue/i.test(reason)), 'mentions the colour');
    assert.ok(matches[0].reasons.some((reason) => /library/i.test(reason)), 'mentions the library');
    assert.ok(matches[0].reasons.some((reason) => /hours after/.test(reason)), 'mentions the time gap');
  });

  test('different categories are never compared', () => {
    const phone = {
      ...base,
      id: 3,
      type: 'found',
      name: 'Black smartphone',
      category: 'Phones & Gadgets',
      location: 'Library',
      description: 'Black phone in a clear case',
      event_time: at(-2)
    };
    assert.deepStrictEqual(findMatches(lostBottle, [phone]), []);
  });

  test('a different colour is a weaker match than the same colour', () => {
    const red = scorePair(lostBottle, {
      ...foundBottle,
      id: 4,
      name: 'Red bottle with sticker',
      description: 'Red metal bottle with a white sticker on the lid'
    });
    const blue = scorePair(lostBottle, foundBottle);
    assert.ok(blue.score > red.score, `${blue.score} should beat ${red.score}`);
    assert.ok(red.label !== 'STRONG', `red bottle should not be STRONG (got ${red.score})`);
  });

  test('a found report more than a day before the loss gets no time points', () => {
    const early = scoreTime(
      { event_time: at(0) },
      { event_time: at(-48) }
    );
    const soonAfter = scoreTime(
      { event_time: at(-5) },
      { event_time: at(-3) }
    );
    assert.strictEqual(early.points, 0);
    assert.strictEqual(soonAfter.points, 15);
  });

  test('location words alone still earn a partial score', () => {
    const result = scorePair(lostBottle, { ...foundBottle, location: 'Library entrance' });
    assert.strictEqual(result.reasons.some((reason) => /library/i.test(reason)), true);
    assert.ok(result.score >= 60);
  });

  test('matches are capped at three, strongest first', () => {
    const others = [1, 2, 3, 4].map((n) => ({
      ...foundBottle,
      id: 10 + n,
      name: `Blue bottle number ${n}`,
      description: `Blue bottle with a white sticker, found near the library shelf ${n}`
    }));
    const matches = findMatches(lostBottle, others);
    assert.strictEqual(matches.length, 3);
    assert.ok(matches[0].score >= matches[1].score && matches[1].score >= matches[2].score);
  });

  let failures = 0;
  for (const { name, fn } of tests) {
    try {
      fn();
      console.log(`  ok   ${name}`);
    } catch (error) {
      failures += 1;
      console.log(`  FAIL ${name}\n       ${error.message}`);
    }
  }
  console.log(`\n${tests.length - failures}/${tests.length} matching checks passed.`);
  if (failures) process.exitCode = 1;
}
