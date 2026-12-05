// Shared UI pieces. Everything user-supplied is inserted as text nodes —
// innerHTML is used only for the fixed icon markup below.

export const CATEGORIES = [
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

export const LOCATIONS = [
  'School gate',
  'Library',
  'Canteen',
  'Playground',
  'Classroom block',
  'Bus stop',
  'Park',
  'Market',
  'Bus/Auto'
];

const POSTS_KEY = 'claimcheck_tokens';
const CLAIMS_KEY = 'claimcheck_claims';

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg>',
  camera:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 8.5h3.6L8.5 6h7l1.9 2.5H21v10H3z"/><circle cx="12" cy="13.2" r="3.2"/></svg>',
  pin:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  arrow:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15"/><path d="m13 6 6 6-6 6"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg>',
  ticket:
    '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3.5 8.5h21v3.7a2.3 2.3 0 0 0 0 4.6v3.7h-21v-3.7a2.3 2.3 0 0 0 0-4.6V8.5Z"/><path d="M11 8.5v13" stroke-dasharray="2 3"/></svg>',
  copy:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="1"/><path d="M5 15.5V4h11"/></svg>',
  x:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>'
};

/* ------------------------------------------------------------- DOM helpers */

export function el(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      switch (key) {
        case 'class':
          node.className = value;
          break;
        case 'text':
          node.textContent = value;
          break;
        case 'html':
          node.innerHTML = value; // fixed icon markup only
          break;
        case 'dataset':
          Object.assign(node.dataset, value);
          break;
        case 'style':
          Object.assign(node.style, value);
          break;
        case 'on':
          for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
          break;
        default:
          // `list` and `form` are read-only element properties, so attributes win.
          if (key in node && key !== 'list' && key !== 'form') node[key] = value;
          else node.setAttribute(key, value === true ? '' : value);
      }
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function icon(name, size = 16) {
  const span = el('span', { class: 'icon', 'aria-hidden': 'true', html: ICONS[name] || '' });
  span.style.width = `${size}px`;
  span.style.height = `${size}px`;
  return span;
}

export function fact(label, value) {
  return el('div', { class: 'fact' }, el('dt', { class: 'fact__label mono', text: label }), el('dd', { class: 'fact__value', text: value }));
}

/* ------------------------------------------------------------------ format */

export const fmtTicket = (id) => `LF-${String(id).padStart(4, '0')}`;
export const itemHref = (id) => `#/item/${id}`;

export function timeAgo(iso) {
  const stamp = Date.parse(iso);
  if (!Number.isFinite(stamp)) return 'at some point';
  const minutes = Math.round((Date.now() - stamp) / 60000);
  const future = minutes < 0;
  const mins = Math.abs(minutes);

  const phrase = (() => {
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'}`;
    const days = Math.round(hours / 24);
    if (days < 7) return `${days} day${days === 1 ? '' : 's'}`;
    const weeks = Math.round(days / 7);
    if (weeks < 5) return `${weeks} wk${weeks === 1 ? '' : 's'}`;
    const months = Math.round(days / 30);
    return `${months} mo${months === 1 ? '' : 's'}`;
  })();

  if (phrase === 'just now') return phrase;
  return future ? `in ${phrase}` : `${phrase} ago`;
}

export function exactTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function humanWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === startOfToday) return `Today, ${time}`;
  if (day === startOfToday - 86400000) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}

/* ------------------------------------------------------------------- local */

function readStore(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.token === 'string') : [];
  } catch {
    return [];
  }
}

export const savedPosts = () => readStore(POSTS_KEY);
export const savedClaims = () => readStore(CLAIMS_KEY);
export const postFor = (id) => savedPosts().find((post) => Number(post.id) === Number(id)) || null;
export const isMyPost = (id) => Boolean(postFor(id));

export function savePost(entry) {
  const posts = savedPosts().filter((post) => post.token !== entry.token);
  posts.unshift({ ...entry, saved_at: new Date().toISOString() });
  try {
    localStorage.setItem(POSTS_KEY, JSON.stringify(posts.slice(0, 50)));
  } catch {
    /* private browsing: the link on screen still works */
  }
}

export function saveClaim(entry) {
  const claims = savedClaims().filter((claim) => claim.token !== entry.token);
  claims.unshift({ ...entry, saved_at: new Date().toISOString() });
  try {
    localStorage.setItem(CLAIMS_KEY, JSON.stringify(claims.slice(0, 50)));
  } catch {
    /* ignore */
  }
}

export const flash = (message) => sessionStorage.setItem('claimcheck_flash', message);

/* ------------------------------------------------------------------ chrome */

export function renderChrome() {
  const header = document.getElementById('topbar');
  const bar = document.getElementById('mobilebar');
  const path = location.hash.replace(/^#/, '') || '/';
  const posts = savedPosts();

  const navLink = (href, label, current, extraClass = '') =>
    el('a', {
      class: `topnav__link ${extraClass}`.trim(),
      href,
      text: label,
      'aria-current': current ? 'page' : null
    });

  header.replaceChildren(
    el(
      'div',
      { class: 'wrap topbar__inner' },
      el(
        'a',
        { class: 'wordmark', href: '#/', 'aria-label': 'Claimcheck, home' },
        el('span', { class: 'wordmark__mark', html: ICONS.ticket }),
        el('span', { class: 'wordmark__text', text: 'Claimcheck' })
      ),
      el(
        'nav',
        { class: 'topnav', 'aria-label': 'Main' },
        navLink('#/', 'Board', path === '/' || path.startsWith('/item'), 'topnav__link--board'),
        navLink('#/post', 'Report an item', path.startsWith('/post'), 'topnav__link--post'),
        posts.length ? navLink('#/mine', `My posts (${posts.length})`, path.startsWith('/mine')) : null
      )
    )
  );

  bar.replaceChildren(el('div', { class: 'wrap mobilebar__inner' }, el('a', { class: 'btn btn--primary mobilebar__cta', href: '#/post' }, 'Report an item')));
}

export function toast(message) {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.classList.add('is-on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('is-on'), 3800);
}

/* ------------------------------------------------------------------ pieces */

export function ticketRow(item, options = {}) {
  const mine = options.mine === undefined ? isMyPost(item.id) : options.mine;
  const href = options.href || itemHref(item.id);

  return el(
    'a',
    { class: `ticket ticket--${item.type}`, href },
    el(
      'span',
      { class: 'ticket__stub' },
      el('span', { class: 'ticket__number mono', text: fmtTicket(item.id) }),
      el('span', { class: 'ticket__label', text: item.type.toUpperCase() })
    ),
    el(
      'span',
      { class: 'ticket__main' },
      el(
        'span',
        { class: 'ticket__title' },
        el('span', { class: 'ticket__name', text: item.name }),
        mine ? el('span', { class: 'badge', text: 'Your post' }) : null
      ),
      el('span', { class: 'ticket__meta mono', text: `${item.category} · ${item.location} · ${timeAgo(item.event_time)}` }),
      el('span', { class: 'ticket__desc', text: item.description })
    ),
    item.photo
      ? el('img', { class: 'thumb ticket__thumb', src: item.photo, alt: `Photo of ${item.name}`, loading: 'lazy' })
      : el('span', { class: 'thumb thumb--empty ticket__thumb', 'aria-hidden': 'true' })
  );
}

export function skeletonRows(count = 4) {
  return Array.from({ length: count }, () =>
    el(
      'div',
      { class: 'ticket ticket--skeleton', 'aria-hidden': 'true' },
      el('span', { class: 'ticket__stub' }, el('span', { class: 'bar bar--num' }), el('span', { class: 'bar bar--label' })),
      el(
        'span',
        { class: 'ticket__main' },
        el('span', { class: 'bar bar--name' }),
        el('span', { class: 'bar bar--meta' }),
        el('span', { class: 'bar bar--desc' })
      ),
      el('span', { class: 'thumb thumb--empty ticket__thumb' })
    )
  );
}

export function emptyState({ title, body, ctaLabel, ctaHref, onCta }) {
  const cta = ctaLabel
    ? ctaHref
      ? el('a', { class: 'btn btn--primary', href: ctaHref, text: ctaLabel })
      : el('button', { type: 'button', class: 'btn btn--primary', text: ctaLabel, on: { click: onCta } })
    : null;

  return el(
    'div',
    { class: 'empty-state' },
    el('p', { class: 'empty-state__title', text: title }),
    body ? el('p', { class: 'empty-state__body', text: body }) : null,
    cta
  );
}

export function sectionHead(title, note) {
  return el(
    'div',
    { class: 'section-head' },
    el('h2', { class: 'section-title', text: title }),
    note ? el('p', { class: 'section-note', text: note }) : null
  );
}

function matchRow(match, index) {
  return el(
    'li',
    { class: 'match', style: { animationDelay: `${Math.min(index, 3) * 70}ms` } },
    el(
      'a',
      { class: 'match__link', href: itemHref(match.id) },
      el(
        'span',
        { class: 'match__head' },
        el('span', { class: `match__label match__label--${match.label.toLowerCase()}`, text: match.label }),
        el('span', { class: 'match__ticket mono', text: fmtTicket(match.id) }),
        el('span', { class: `type type--${match.type} mono`, text: match.type.toUpperCase() })
      ),
      el('span', { class: 'match__name', text: match.name }),
      el('span', { class: 'match__meta mono', text: `${match.category} · ${match.location} · ${timeAgo(match.event_time)}` }),
      (match.reasons || []).length
        ? el(
            'span',
            { class: 'match__reasons', role: 'list' },
            (match.reasons || []).map((reason, reasonIndex) => {
              const text = el('span', { class: 'match__reason-text', text: reason });
              text.style.setProperty('--i', String(reasonIndex));
              return el('span', { class: 'match__reason', role: 'listitem' }, text);
            })
          )
        : null
    )
  );
}

export function matchesPanel(matches, { title = 'Possible matches', note, empty } = {}) {
  if (!matches || !matches.length) {
    if (!empty) return null;
    return el('section', { class: 'matches' }, sectionHead(title), el('p', { class: 'matches__empty', text: empty }));
  }
  return el(
    'section',
    { class: 'matches' },
    sectionHead(title, note),
    el('ul', { class: 'matches__list' }, matches.map((match, index) => matchRow(match, index)))
  );
}

export function errorPanel(message, onRetry) {
  return el(
    'div',
    { class: 'error-panel', role: 'alert' },
    el('p', { class: 'error-panel__text', text: message }),
    onRetry ? el('button', { type: 'button', class: 'btn btn--ghost', text: 'Try again', on: { click: onRetry } }) : null
  );
}

export function stamp(text = 'RETURNED') {
  return el('div', { class: 'stamp', role: 'status' }, el('span', { class: 'stamp__text', text }));
}

/* ------------------------------------------------------------------- forms */

export function field({ name, label, hint, optional = false, control, aside }) {
  control.id = control.id || `field-${name}`;
  control.name = name;
  const hintId = hint ? `${control.id}-hint` : null;
  const errorId = `${control.id}-error`;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');
  control.setAttribute('aria-describedby', describedBy);

  return el(
    'div',
    { class: 'field', dataset: { field: name } },
    el(
      'div',
      { class: 'field__top' },
      el('label', { class: 'field__label', for: control.id, text: label }),
      aside || null,
      optional ? el('span', { class: 'field__optional', text: 'Optional' }) : null
    ),
    control,
    hint ? el('p', { class: 'field__hint', id: hintId, text: hint }) : null,
    el('p', { class: 'field__error', id: errorId, dataset: { errorFor: name }, role: 'alert' })
  );
}

export function setFormErrors(form, errors) {
  form.querySelectorAll('[data-error-for]').forEach((node) => {
    node.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((node) => node.removeAttribute('aria-invalid'));
  form.querySelectorAll('.field.is-invalid').forEach((node) => node.classList.remove('is-invalid'));

  const entries = Object.entries(errors || {});
  if (!entries.length) return;

  let first = null;
  for (const [name, message] of entries) {
    const errorNode = form.querySelector(`[data-error-for="${name}"]`);
    if (errorNode) {
      errorNode.textContent = message;
      const wrap = errorNode.closest('.field');
      if (wrap) wrap.classList.add('is-invalid');
    }
    const control = form.elements[name];
    if (control) {
      control.setAttribute('aria-invalid', 'true');
      if (!first) first = control;
    }
  }
  if (first) first.focus();
}

export function formError(form, message) {
  const node = form.querySelector('.form__error');
  if (node) node.textContent = message || '';
}

/* ---------------------------------------------------------------- clipboard */

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea', { class: 'sr-only', value: text, 'aria-hidden': 'true' });
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

export function copyLine(value, { note } = {}) {
  const label = el('span', { text: 'Copy' });
  const button = el(
    'button',
    { type: 'button', class: 'btn btn--ghost btn--small copy__btn' },
    icon('copy'),
    label
  );

  button.addEventListener('click', async () => {
    const ok = await copyText(value);
    label.textContent = ok ? 'Copied' : 'Select it';
    button.classList.toggle('is-done', ok);
    setTimeout(() => {
      label.textContent = 'Copy';
      button.classList.remove('is-done');
    }, 2400);
  });

  return el(
    'div',
    { class: 'copy' },
    el('div', { class: 'copy__row' }, el('code', { class: 'copy__value', text: value }), button),
    note ? el('p', { class: 'copy__note', text: note }) : null
  );
}

/* -------------------------------------------------------------------- misc */

export function debounce(fn, wait = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function animateCount(node, target) {
  const end = Number(target) || 0;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    node.textContent = String(end);
    return;
  }
  const started = performance.now();
  const duration = 650;
  const tick = (now) => {
    const progress = Math.min(1, (now - started) / duration);
    node.textContent = String(Math.round(end * (1 - Math.pow(1 - progress, 3))));
    if (progress < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/;

export function looksLikeContact(text) {
  return EMAIL_PATTERN.test(text) || PHONE_PATTERN.test(text);
}

export function contactWarning(control) {
  const note = el('p', {
    class: 'contact-warning',
    role: 'status',
    text: 'This looks like personal contact info. Only share it if you trust this person.'
  });
  note.hidden = true;
  control.addEventListener('input', () => {
    note.hidden = !looksLikeContact(control.value);
  });
  return note;
}

// Downscale to max 800px wide, JPEG at 0.8, and refuse anything still over 400KB.
export function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('That file is not an image. Try a JPG or PNG.'));
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 800 / (image.width || 800));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff'; // JPEG has no transparency
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      const bytes = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
      if (bytes > 400 * 1024) {
        reject(new Error('Even after resizing that photo is over 400 KB. Try a smaller one.'));
        return;
      }
      resolve({ dataUrl, bytes });
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That image couldn't be read. Try a different file."));
    };

    image.src = url;
  });
}
