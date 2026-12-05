import { api } from '../api.js';
import {
  el,
  icon,
  fmtTicket,
  timeAgo,
  ticketRow,
  emptyState,
  savedPosts,
  savedClaims
} from '../ui.js';

export async function render(root) {
  document.title = 'My posts · Claimcheck';

  const posts = savedPosts();
  const claimEntries = savedClaims();

  const postResults = await Promise.all(
    posts.map(async (entry) => {
      try {
        const data = await api.getManage(entry.token);
        return { entry, data };
      } catch {
        return { entry, gone: true };
      }
    })
  );

  const claimResults = await Promise.all(
    claimEntries.map(async (entry) => {
      try {
        const data = await api.getThread(entry.token);
        return { entry, data };
      } catch {
        return { entry, gone: true };
      }
    })
  );

  const postsSection = el(
    'section',
    { class: 'mine__section' },
    el('h2', { class: 'section-title', text: 'Your tickets' }),
    postResults.length
      ? el(
          'div',
          { class: 'mine__list' },
          postResults.map((result) => {
            if (result.gone) {
              return el(
                'div',
                { class: 'mine__block mine__block--gone' },
                el('p', { class: 'mono', text: fmtTicket(result.entry.id) }),
                el('p', { text: `${result.entry.name} — no longer on the board.` })
              );
            }
            const item = result.data.item;
            const claimCount = result.data.claims.length;
            return el(
              'div',
              { class: 'mine__block' },
              ticketRow(item, { mine: true, href: `#/manage/${result.entry.token}` }),
              el(
                'div',
                { class: 'mine__actions' },
                el('p', {
                  class: 'mono mine__count',
                  text: claimCount ? `${claimCount} claim${claimCount === 1 ? '' : 's'}` : 'No claims yet'
                }),
                el('a', { class: 'btn btn--ghost btn--small', href: `#/manage/${result.entry.token}` }, 'Manage'),
                el('a', { class: 'btn btn--quiet btn--small', href: `#/item/${item.id}` }, 'Public page')
              )
            );
          })
        )
      : emptyState({
          title: 'No tickets saved here yet.',
          body: "When you report something, its manage link is kept in this browser so you can come back to it.",
          ctaLabel: 'Report an item',
          ctaHref: '#/post'
        })
  );

  const claimsSection = el(
    'section',
    { class: 'mine__section' },
    el('h2', { class: 'section-title', text: 'Your claims' }),
    claimResults.length
      ? el(
          'div',
          { class: 'mine__claims' },
          claimResults.map((result) => {
            if (result.gone) {
              return el(
                'div',
                { class: 'claimlink claimlink--gone' },
                el('p', { class: 'mono', text: fmtTicket(result.entry.id) }),
                el('p', { text: `${result.entry.item_name} — this thread is no longer available.` })
              );
            }
            const { item } = result.data;
            const last = result.data.messages[result.data.messages.length - 1];
            return el(
              'a',
              { class: 'claimlink', href: `#/thread/${result.entry.token}` },
              el(
                'span',
                { class: 'claimlink__top' },
                el('span', { class: 'claimlink__name', text: item.name }),
                el('span', { class: 'claimlink__time mono', text: timeAgo(last ? last.created_at : result.entry.saved_at) })
              ),
              el('span', { class: 'claimlink__meta mono', text: `${item.ticket} · ${result.data.closed ? 'CLOSED' : 'OPEN'}` }),
              last ? el('span', { class: 'claimlink__preview', text: last.body }) : null
            );
          })
        )
      : el('p', { class: 'muted', text: 'No claims saved in this browser. When you claim something, the thread link is kept here.' })
  );

  root.append(
    el(
      'div',
      { class: 'wrap mine' },
      el('a', { class: 'backlink', href: '#/' }, icon('arrow', 14), 'Back to the board'),
      el(
        'header',
        { class: 'page-head' },
        el('p', { class: 'eyebrow', text: 'Saved on this device' }),
        el('h1', { class: 'page-title' }, 'Your half of the ', el('em', { text: 'tickets.' })),
        el('p', {
          class: 'page-lede',
          text: "Manage links live in this browser, not on an account. Clear your browser data and they're gone — that's the trade for collecting no contact details."
        })
      ),
      postsSection,
      claimsSection
    )
  );
}
