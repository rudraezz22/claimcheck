import { api } from '../api.js';
import {
  el,
  icon,
  stamp,
  timeAgo,
  matchesPanel,
  flash,
  contactWarning,
  itemHref
} from '../ui.js';

export async function render(root, params) {
  const token = params[0];
  const data = await api.getManage(token);
  const item = data.item;

  let claims = data.claims;
  let selectedId = claims.length ? claims[0].id : null;
  let pollTimer = null;
  const timeouts = [];

  document.title = `Manage ${item.ticket} · Claimcheck`;

  const actionError = el('p', { class: 'form__error', role: 'alert' });

  /* --------------------------------------------------------------- summary */

  const returnButton = el('button', { type: 'button', class: 'btn btn--danger', text: 'Mark as returned' });
  const deleteButton = el('button', { type: 'button', class: 'btn btn--quiet', text: 'Delete post' });
  const cancelButton = el('button', { type: 'button', class: 'btn btn--quiet btn--small', text: 'Cancel' });
  cancelButton.hidden = true;

  let returnArmed = false;
  let deleteArmed = false;

  function disarm() {
    returnArmed = false;
    deleteArmed = false;
    returnButton.disabled = false;
    deleteButton.disabled = false;
    returnButton.textContent = 'Mark as returned';
    deleteButton.textContent = 'Delete post';
    returnButton.classList.remove('is-armed');
    deleteButton.classList.remove('is-armed');
    cancelButton.hidden = true;
  }

  cancelButton.addEventListener('click', disarm);

  returnButton.addEventListener('click', async () => {
    if (!returnArmed) {
      disarm();
      returnArmed = true;
      returnButton.textContent = "Yes, it's been returned";
      returnButton.classList.add('is-armed');
      cancelButton.hidden = false;
      return;
    }

    returnButton.disabled = true;
    returnButton.textContent = 'Closing the ticket…';
    try {
      await api.markReturned(token);
      const mark = stamp('RETURNED');
      card.append(mark);
      timeouts.push(
        setTimeout(() => {
          card.classList.add('is-going');
          timeouts.push(
            setTimeout(() => {
              flash('Nice. One less lost thing in the world.');
              location.hash = '#/';
            }, 300)
          );
        }, 900)
      );
    } catch (error) {
      actionError.textContent = error.message;
      disarm();
    }
  });

  deleteButton.addEventListener('click', async () => {
    if (!deleteArmed) {
      disarm();
      deleteArmed = true;
      deleteButton.textContent = 'Yes, delete this post';
      deleteButton.classList.add('is-armed');
      cancelButton.hidden = false;
      return;
    }

    deleteButton.disabled = true;
    try {
      await api.deletePost(token);
      flash('Ticket deleted. The board is a little emptier.');
      location.hash = '#/mine';
    } catch (error) {
      actionError.textContent = error.message;
      disarm();
    }
  });

  const card = el(
    'div',
    { class: 'manage__card' },
    el(
      'div',
      { class: 'manage__card-top' },
      el('p', { class: 'manage__name', text: item.name }),
      el(
        'p',
        { class: `manage__status mono${item.status === 'returned' ? ' is-returned' : ''}` },
        item.status === 'returned' ? 'RETURNED' : 'ACTIVE'
      )
    ),
    el('p', {
      class: 'manage__meta mono',
      text: `${item.ticket} · ${item.category} · ${item.location} · ${timeAgo(item.event_time)}`
    }),
    el('p', { class: 'prose', text: item.description }),
    item.photo ? el('img', { class: 'manage__photo', src: item.photo, alt: `Photo of ${item.name}` }) : null,
    item.secret_detail
      ? el(
          'p',
          { class: 'manage__secret' },
          el('span', { class: 'manage__secret-label mono', text: 'Secret detail' }),
          el('span', { text: item.secret_detail })
        )
      : null,
    el('a', { class: 'manage__public', href: itemHref(item.id) }, 'See the public ticket', icon('arrow', 14)),
    item.status === 'active'
      ? el('div', { class: 'manage__actions' }, returnButton, deleteButton, cancelButton)
      : el('div', { class: 'manage__actions' }, deleteButton, cancelButton),
    actionError
  );

  const matches = matchesPanel(data.matches, {
    title: 'Matches that might be yours',
    note: 'Found reports that look like the other half of this ticket.',
    empty: item.status === 'active' ? 'Nothing matches yet. We check every time someone posts.' : undefined
  });

  /* ----------------------------------------------------------------- inbox */

  const inboxHost = el('section', { class: 'inbox', 'aria-labelledby': 'claims-title' });
  const threadHost = el('section', { class: 'thread', 'aria-label': 'Conversation' });

  function bubble(message, claim) {
    const mine = message.sender === 'poster';
    return el(
      'div',
      { class: `msg ${mine ? 'msg--mine' : 'msg--theirs'}` },
      el('p', { class: 'msg__body', text: message.body }),
      el('p', { class: 'msg__meta mono', text: `${mine ? 'You' : claim.claimant_name} · ${timeAgo(message.created_at)}` })
    );
  }

  function replyForm(claim) {
    const textarea = el('textarea', {
      rows: 3,
      maxlength: '1000',
      placeholder: `Reply to ${claim.claimant_name}…`,
      'aria-label': `Reply to ${claim.claimant_name}`
    });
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
        const result = await api.replyAsPoster(token, claim.id, message);
        claim.messages.push(result.message);
        textarea.value = '';
        paintThread({ fresh: false });
      } catch (err) {
        error.textContent = err.message;
        button.disabled = false;
      }
    });

    return form;
  }

  function paintThread() {
    const claim = claims.find((entry) => entry.id === selectedId);
    const oldArea = threadHost.querySelector('.reply textarea');
    const draft = oldArea ? oldArea.value : '';
    const focused = oldArea && document.activeElement === oldArea;

    if (!claim) {
      threadHost.replaceChildren(
        el('div', { class: 'thread__empty' }, el('p', { class: 'muted', text: 'Choose a claim to read the conversation.' }))
      );
      return;
    }

    const head = el(
      'div',
      { class: 'thread__head' },
      el('h3', { class: 'thread__name', text: claim.claimant_name }),
      el('p', {
        class: 'thread__meta mono',
        text: `${claim.messages.length} message${claim.messages.length === 1 ? '' : 's'} · started ${timeAgo(claim.created_at)}`
      })
    );

    const list = el('div', { class: 'messages' }, claim.messages.map((message) => bubble(message, claim)));
    const footer =
      item.status === 'active'
        ? replyForm(claim)
        : el('p', { class: 'thread__closed', text: 'This ticket is closed, so the thread is read-only.' });

    threadHost.replaceChildren(head, list, footer);

    const area = threadHost.querySelector('.reply textarea');
    if (area && draft) area.value = draft;
    if (area && focused) area.focus();
    list.scrollTop = list.scrollHeight;
  }

  function paintInbox() {
    const head = el(
      'div',
      { class: 'section-head section-head--inbox' },
      el('h2', { class: 'section-title', id: 'claims-title', text: 'Claims' }),
      el('p', { class: 'section-note', text: claims.length ? `${claims.length} ${claims.length === 1 ? 'person has' : 'people have'} written in` : 'Waiting for the first one' })
    );

    if (!claims.length) {
      inboxHost.replaceChildren(
        head,
        el(
          'div',
          { class: 'inbox__empty' },
          el('p', { class: 'inbox__empty-title', text: 'No claims yet.' }),
          el('p', { class: 'muted', text: 'We check again every 10 seconds. When someone writes, their message lands here.' })
        )
      );
      return;
    }

    const rows = claims.map((claim) => {
      const active = claim.id === selectedId;
      const row = el(
        'button',
        {
          type: 'button',
          class: `claimrow${active ? ' is-active' : ''}`,
          'aria-pressed': String(active),
          on: {
            click: () => {
              selectedId = claim.id;
              paintInbox();
              paintThread();
            }
          }
        },
        el(
          'span',
          { class: 'claimrow__top' },
          el('span', { class: 'claimrow__name', text: claim.claimant_name }),
          el('span', { class: 'claimrow__time mono', text: timeAgo(claim.created_at) })
        ),
        claim.messages.length ? el('span', { class: 'claimrow__preview', text: claim.messages[0].body }) : null,
        claim.secret_answer
          ? el(
              'span',
              { class: 'claimrow__secret' },
              el('span', { class: 'claimrow__secret-label mono', text: 'Secret answer' }),
              el('span', { class: 'claimrow__secret-text', text: claim.secret_answer })
            )
          : null
      );
      return row;
    });

    inboxHost.replaceChildren(head, el('div', { class: 'claims' }, rows));
  }

  paintInbox();
  paintThread();

  pollTimer = setInterval(async () => {
    if (document.hidden) return;
    const active = document.activeElement;
    if (active && active.closest && active.closest('.inbox, .reply')) return; // don't yank focus mid-type
    try {
      const fresh = await api.getManage(token);
      claims = fresh.claims;
      if (selectedId && !claims.some((claim) => claim.id === selectedId)) {
        selectedId = claims.length ? claims[0].id : null;
      }
      if (!selectedId && claims.length) selectedId = claims[0].id;
      paintInbox();
      paintThread();
    } catch {
      /* keep showing the last known conversation */
    }
  }, 10000);

  const header = el(
    'header',
    { class: 'page-head page-head--manage' },
    el('p', { class: 'eyebrow', text: 'Manage ticket' }),
    el(
      'h1',
      { class: 'page-title manage__title' },
      item.ticket,
      ' ',
      el('span', { class: `type type--${item.type} mono`, text: item.type.toUpperCase() })
    ),
    el('p', {
      class: 'page-lede',
      text:
        item.status === 'returned'
          ? 'This ticket is closed. The conversation stays here if you need it.'
          : 'This page is the poster side of the ticket. Nobody else can see it, or the secret detail.'
    })
  );

  root.append(
    el(
      'div',
      { class: 'wrap manage' },
      el('a', { class: 'backlink', href: '#/' }, icon('arrow', 14), 'Back to the board'),
      header,
      el('div', { class: 'manage__grid' }, el('div', { class: 'manage__left' }, card), el('div', { class: 'manage__right' }, inboxHost, threadHost)),
      matches
    )
  );

  return () => {
    if (pollTimer) clearInterval(pollTimer);
    timeouts.forEach(clearTimeout);
  };
}
