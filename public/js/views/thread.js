import { api } from '../api.js';
import {
  el,
  icon,
  timeAgo,
  humanWhen,
  contactWarning,
  itemHref
} from '../ui.js';

export async function render(root, params) {
  const token = params[0];
  let current = await api.getThread(token);

  document.title = `Your claim on ${current.item.ticket} · Claimcheck`;

  const messagesHost = el('div', { class: 'messages', 'aria-live': 'polite' });
  const replyHost = el('div', { class: 'reply-host' });
  let pollTimer = null;

  function bubble(message) {
    const mine = message.sender === 'claimant';
    return el(
      'div',
      { class: `msg ${mine ? 'msg--mine' : 'msg--theirs'}` },
      el('p', { class: 'msg__body', text: message.body }),
      el('p', { class: 'msg__meta mono', text: `${mine ? 'You' : 'Poster'} · ${timeAgo(message.created_at)}` })
    );
  }

  function closedNote() {
    return el('p', { class: 'thread__closed', text: 'This ticket is closed. The item is no longer open for replies.' });
  }

  function replyForm() {
    const textarea = el('textarea', { rows: 3, maxlength: '1000', placeholder: 'Write back privately…', 'aria-label': 'Your reply' });
    const warning = contactWarning(textarea);
    const error = el('p', { class: 'field__error', role: 'alert' });

    const form = el(
      'form',
      { class: 'reply' },
      textarea,
      warning,
      error,
      el('div', { class: 'reply__actions' }, el('button', { type: 'submit', class: 'btn btn--primary btn--small' }, 'Send', icon('arrow', 14)))
    );

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.textContent = '';
      const message = textarea.value.trim();
      if (!message) {
        error.textContent = 'Write a message first.';
        textarea.focus();
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        const result = await api.replyAsClaimant(token, message);
        current.messages.push(result.message);
        textarea.value = '';
        paint();
        const area = replyHost.querySelector('textarea');
        if (area) area.focus();
      } catch (err) {
        error.textContent = err.message;
        button.disabled = false;
      }
    });

    return form;
  }

  function paint({ rebuildForm = false } = {}) {
    messagesHost.replaceChildren(...current.messages.map(bubble));
    if (rebuildForm) replyHost.replaceChildren(current.closed ? closedNote() : replyForm());
    messagesHost.scrollTop = messagesHost.scrollHeight;
  }

  paint({ rebuildForm: true });

  const item = current.item;
  const aside = el(
    'aside',
    { class: 'threadpage__aside' },
    el(
      'div',
      { class: 'minicard' },
      el('p', { class: 'minicard__ticket mono', text: item.ticket }),
      el('p', { class: 'minicard__name', text: item.name }),
      el('p', { class: 'minicard__meta mono', text: `${item.type.toUpperCase()} · ${item.category} · ${item.location}` }),
      el('p', { class: 'minicard__meta mono', text: humanWhen(item.event_time) }),
      el('a', { class: 'minicard__link', href: itemHref(item.id) }, 'See the public ticket', icon('arrow', 14))
    ),
    el(
      'div',
      { class: 'safety' },
      el('h2', { class: 'safety__title', text: 'Before you meet' }),
      el('p', {
        class: 'safety__text',
        text:
          "Keep it in here until you trust them. Meet in a public place such as the school office, and don't share your address or phone number."
      })
    )
  );

  root.append(
    el(
      'div',
      { class: 'wrap threadpage' },
      el('a', { class: 'backlink', href: '#/' }, icon('arrow', 14), 'Back to the board'),
      el(
        'header',
        { class: 'page-head' },
        el('p', { class: 'eyebrow', text: 'Private thread' }),
        el('h1', { class: 'page-title' }, 'Your claim on ', el('em', { text: item.name })),
        el('p', { class: 'page-lede', text: `Only you and the poster can read this. Posted by ${item.display_name}.` })
      ),
      el(
        'div',
        { class: 'threadpage__grid' },
        el('section', { class: 'thread thread--claimant' }, el('h2', { class: 'thread__heading', text: 'Conversation' }), messagesHost, replyHost),
        aside
      )
    )
  );

  pollTimer = setInterval(async () => {
    if (document.hidden) return;
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.reply')) return;
    try {
      const fresh = await api.getThread(token);
      const wasClosed = current.closed;
      current = fresh;
      paint({ rebuildForm: wasClosed !== fresh.closed });
    } catch {
      /* keep what we have */
    }
  }, 10000);

  return () => {
    if (pollTimer) clearInterval(pollTimer);
  };
}
