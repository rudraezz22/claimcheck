import { api } from '../api.js';
import {
  el,
  icon,
  CATEGORIES,
  ticketRow,
  skeletonRows,
  emptyState,
  errorPanel,
  animateCount,
  debounce
} from '../ui.js';

const SEGMENTS = [
  { value: 'all', label: 'All' },
  { value: 'lost', label: 'Lost' },
  { value: 'found', label: 'Found' }
];

export async function render(root) {
  document.title = 'Claimcheck — Somebody has your blue bottle.';

  const state = { q: '', type: 'all', category: 'All' };
  let items = [];

  const openCount = el('strong', { class: 'counter__num mono', text: '0' });
  const returnedCount = el('strong', { class: 'counter__num mono', text: '0' });

  const hero = el(
    'section',
    { class: 'hero' },
    el(
      'div',
      { class: 'wrap' },
      el('p', { class: 'eyebrow', text: 'Lost & found, without the group chat' }),
      el('h1', { class: 'hero__title' }, 'Somebody has your ', el('em', { text: 'blue bottle.' })),
      el(
        'div',
        { class: 'hero__row' },
        el(
          'div',
          { class: 'hero__lede-wrap' },
          el('p', {
            class: 'hero__lede',
            text:
              'Post what went missing or what you picked up. Claimcheck looks for the other half of the ticket, keeps you private, and gets the thing back to its person.'
          }),
          el('p', { class: 'hero__fine mono', text: 'No phone numbers. No emails. Just a ticket.' })
        ),
        el(
          'div',
          { class: 'hero__side' },
          el(
            'p',
            { class: 'counters', 'aria-label': 'Board totals' },
            el('span', { class: 'counter' }, openCount, el('span', { class: 'counter__label', text: 'open tickets' })),
            el('span', { class: 'counters__sep', text: '·', 'aria-hidden': 'true' }),
            el('span', { class: 'counter' }, returnedCount, el('span', { class: 'counter__label', text: 'returned' }))
          ),
          el(
            'div',
            { class: 'hero__actions' },
            el('a', { class: 'btn btn--primary', href: '#/post?type=lost' }, 'I lost something'),
            el('a', { class: 'btn btn--ghost', href: '#/post?type=found' }, 'I found something')
          )
        )
      )
    )
  );

  const search = el('input', {
    type: 'search',
    id: 'board-search',
    class: 'input search__input',
    placeholder: "Search 'blue bottle', 'library'...",
    autocomplete: 'off',
    'aria-controls': 'board-list'
  });

  const segmentButtons = SEGMENTS.map(({ value, label }) => {
    const button = el('button', { type: 'button', class: 'segmented__btn', text: label, 'aria-pressed': String(state.type === value) });
    button.addEventListener('click', () => {
      state.type = value;
      syncControls();
      paint();
    });
    return { value, button };
  });

  const chipButtons = ['All', ...CATEGORIES].map((category) => {
    const button = el('button', {
      type: 'button',
      class: 'chip',
      text: category,
      'aria-pressed': String(state.category === category)
    });
    button.addEventListener('click', () => {
      state.category = category;
      syncControls();
      paint();
    });
    return { value: category, button };
  });

  const listHost = el('div', { class: 'board__list', id: 'board-list', 'aria-live': 'polite', 'aria-busy': 'true' });
  listHost.append(...skeletonRows(4));

  const board = el(
    'section',
    { class: 'wrap board', 'aria-labelledby': 'board-title' },
    el(
      'div',
      { class: 'board__top' },
      el('h2', { class: 'section-title', id: 'board-title', text: 'The board' }),
      el('p', { class: 'board__hint mono', text: 'Newest first' })
    ),
    el(
      'div',
      { class: 'controls' },
      el(
        'div',
        { class: 'search' },
        icon('search', 18),
        el('label', { class: 'sr-only', for: 'board-search', text: 'Search the board' }),
        search
      ),
      el('div', { class: 'segmented', role: 'group', 'aria-label': 'Filter by type' }, segmentButtons.map((s) => s.button))
    ),
    el('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by category' }, chipButtons.map((c) => c.button)),
    listHost
  );

  root.append(hero, board);

  function syncControls() {
    segmentButtons.forEach(({ value, button }) => button.setAttribute('aria-pressed', String(state.type === value)));
    chipButtons.forEach(({ value, button }) => button.setAttribute('aria-pressed', String(state.category === value)));
  }

  function clearFilters() {
    state.q = '';
    state.type = 'all';
    state.category = 'All';
    search.value = '';
    syncControls();
    paint();
  }

  function passes(item) {
    if (state.type !== 'all' && item.type !== state.type) return false;
    if (state.category !== 'All' && item.category !== state.category) return false;
    if (!state.q) return true;
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const haystack = `${item.name} ${item.description} ${item.location} ${item.category}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  }

  function paint() {
    const filtered = items.filter(passes);
    listHost.replaceChildren();
    listHost.setAttribute('aria-busy', 'false');

    if (!filtered.length) {
      const narrowed = items.length > 0;
      listHost.append(
        emptyState({
          title: narrowed ? 'Nothing matches that. Yet.' : 'Nothing lost here. Yet.',
          body: narrowed
            ? 'Try a broader word, or clear the filters to see the whole board.'
            : 'Be the first to report one — a bottle, a bag, a calculator. It takes a minute.',
          ctaLabel: narrowed ? 'Clear filters' : 'Report an item',
          ctaHref: narrowed ? undefined : '#/post',
          onCta: narrowed ? clearFilters : undefined
        })
      );
      return;
    }

    filtered.forEach((item, index) => {
      const row = ticketRow(item);
      row.style.setProperty('--i', String(Math.min(index, 7)));
      row.classList.add('is-enter');
      listHost.append(row);
    });
  }

  search.addEventListener(
    'input',
    debounce(() => {
      state.q = search.value.trim();
      paint();
    }, 140)
  );

  async function load() {
    listHost.setAttribute('aria-busy', 'true');
    listHost.replaceChildren(...skeletonRows(4));
    try {
      const [stats, boardData] = await Promise.all([api.getStats(), api.listItems()]);
      items = boardData.items;
      animateCount(openCount, stats.open);
      animateCount(returnedCount, stats.returned);
      paint();
    } catch (error) {
      listHost.setAttribute('aria-busy', 'false');
      listHost.replaceChildren(errorPanel(error.message, load));
    }
  }

  await load();
  return null;
}
