import { el, emptyState, errorPanel, renderChrome, toast } from './ui.js';
import * as home from './views/home.js';
import * as post from './views/post.js';
import * as item from './views/item.js';
import * as manage from './views/manage.js';
import * as thread from './views/thread.js';
import * as mine from './views/mine.js';

const routes = [
  { pattern: /^\/$/, title: 'Claimcheck — Somebody has your blue bottle.', view: home.render },
  { pattern: /^\/post$/, title: 'Report an item · Claimcheck', view: post.render },
  { pattern: /^\/item\/(\d+)$/, title: 'Ticket · Claimcheck', view: item.render },
  { pattern: /^\/manage\/([A-Za-z0-9_-]{16,})$/, title: 'Manage your ticket · Claimcheck', view: manage.render },
  { pattern: /^\/thread\/([A-Za-z0-9_-]{16,})$/, title: 'Your claim · Claimcheck', view: thread.render },
  { pattern: /^\/mine$/, title: 'My posts · Claimcheck', view: mine.render }
];

let cleanup = null;
let renderId = 0;

function notFound() {
  return el(
    'div',
    { class: 'wrap' },
    emptyState({
      title: 'This page took a walk.',
      body: 'The link might be old or mistyped. The board is still here.',
      ctaLabel: 'Back to the board',
      ctaHref: '#/'
    })
  );
}

async function render() {
  const run = ++renderId;
  const raw = location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const path = pathPart || '/';
  const query = new URLSearchParams(queryPart || '');
  const main = document.getElementById('main');

  if (cleanup) {
    cleanup();
    cleanup = null;
  }

  renderChrome();
  main.replaceChildren();
  window.scrollTo({ top: 0 });

  const matched = routes.map((route) => ({ route, match: path.match(route.pattern) })).find((entry) => entry.match);

  if (!matched) {
    document.title = 'Not found · Claimcheck';
    main.append(notFound());
  } else {
    document.title = matched.route.title;
    try {
      const result = await matched.route.view(main, matched.match.slice(1), query);
      if (run !== renderId) {
        if (typeof result === 'function') result();
      } else if (typeof result === 'function') {
        cleanup = result;
      }
    } catch (error) {
      console.error(error);
      main.replaceChildren(el('div', { class: 'wrap' }, errorPanel(error.message || 'Something went wrong.', render)));
      document.title = 'Something went wrong · Claimcheck';
    }
  }

  const message = sessionStorage.getItem('claimcheck_flash');
  if (message) {
    sessionStorage.removeItem('claimcheck_flash');
    toast(message);
  }
}

window.addEventListener('hashchange', render);
render();
