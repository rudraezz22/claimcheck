import { api, ApiError } from '../api.js';
import {
  el,
  icon,
  fmtTicket,
  timeAgo,
  humanWhen,
  exactTime,
  fact,
  field,
  setFormErrors,
  formError,
  matchesPanel,
  stamp,
  copyLine,
  contactWarning,
  saveClaim,
  isMyPost,
  postFor
} from '../ui.js';

const CLAIM_HELP =
  "Your message goes to the poster privately. Your email and phone number are never shown. Don't share personal details until you're comfortable. Meet in a public place such as the school office.";

export async function render(root, params) {
  const id = Number(params[0]);
  const { item, matches } = await api.getItem(id);
  document.title = `${item.name} · Claimcheck`;

  const mine = isMyPost(item.id);
  const closed = item.status !== 'active';

  const ticketHeader = el(
    'div',
    { class: `detail__ticket detail__ticket--${item.type}` },
    el(
      'div',
      { class: 'detail__stub' },
      el('span', { class: 'detail__number mono', text: fmtTicket(item.id) }),
      el('span', { class: 'detail__label', text: item.type.toUpperCase() })
    ),
    el(
      'div',
      { class: 'detail__intro' },
      el('p', { class: 'detail__posted mono', text: `Posted by ${item.display_name}` }),
      el('h1', { class: 'detail__name', text: item.name }),
      el('p', {
        class: 'detail__meta mono',
        text: `${item.category} · ${item.location} · ${timeAgo(item.event_time)}`
      })
    ),
    item.status === 'returned' ? stamp('RETURNED') : null
  );

  const ownNotice = mine
    ? (() => {
        const entry = postFor(item.id);
        return el(
          'div',
          { class: 'notice' },
          el('p', { class: 'notice__text', text: 'This is your post.' }),
          entry
            ? el('a', { class: 'btn btn--ghost btn--small', href: `#/manage/${entry.token}` }, 'Manage it', icon('arrow', 14))
            : null
        );
      })()
    : null;

  const closedNotice = closed
    ? el('div', { class: 'notice notice--closed' }, el('p', { class: 'notice__text', text: 'This one made it home. The ticket is closed.' }))
    : null;

  const aside = el('aside', { class: 'detail__aside' });

  if (item.photo) {
    aside.append(
      el(
        'figure',
        { class: 'detail__figure' },
        el('img', { class: 'detail__photo', src: item.photo, alt: `Photo of ${item.name}` }),
        el('figcaption', { class: 'detail__figcaption mono', text: `Photo by ${item.display_name}` })
      )
    );
  }

  if (!closed && !mine) {
    aside.append(claimPanel(item));
  }

  const details = el(
    'div',
    { class: 'detail__main' },
    el('h2', { class: 'section-title', text: 'The details' }),
    el('p', { class: 'prose', text: item.description }),
    el(
      'dl',
      { class: 'facts' },
      fact('Category', item.category),
      fact('Location', item.location),
      fact('When', humanWhen(item.event_time)),
      fact('Exact', exactTime(item.event_time)),
      fact('Reported', `${timeAgo(item.created_at)} · ${item.ticket}`),
      fact('Status', item.status === 'returned' ? 'Returned to its person' : 'Open')
    )
  );

  const grid = el('div', { class: 'detail__grid' }, details);
  if (aside.childElementCount) grid.append(aside);
  else grid.classList.add('detail__grid--solo');

  const article = el(
    'article',
    { class: 'wrap detail' },
    el('a', { class: 'backlink', href: '#/' }, icon('arrow', 14), 'Back to the board'),
    ownNotice,
    closedNotice,
    ticketHeader,
    grid,
    matchesPanel(matches, {
      title: 'Possible matches',
      note: 'Each of these is the opposite half of a ticket.',
      empty: closed ? undefined : 'No matches yet. We check again whenever someone posts.'
    })
  );

  root.replaceChildren(article);
}

function claimPanel(item) {
  const panel = el('section', { class: 'claim', id: 'claim' });
  const prompt = item.type === 'found' ? 'This is mine' : 'I found this';
  const title = item.type === 'found' ? 'Is this yours?' : 'Did you find it?';
  const lede =
    item.type === 'found'
      ? 'Tell the poster something only the owner would know. If it is yours, they can hand it back.'
      : 'Tell the poster where it is now. They will get your message privately.';

  const start = el(
    'button',
    { type: 'button', class: 'btn btn--primary btn--wide' },
    icon('check', 16),
    prompt
  );
  start.addEventListener('click', () => {
    panel.replaceChildren(buildForm());
  });

  panel.append(
    el('h2', { class: 'claim__title', text: title }),
    el('p', { class: 'claim__lede', text: lede }),
    start,
          el('p', { class: 'claim__fine mono', text: 'Private by default. No contact details collected.' })
  );

  return panel;

  function buildForm() {
    const nameInput = el('input', { type: 'text', maxlength: '40', placeholder: 'Anonymous', autocomplete: 'name' });
    const messageInput = el('textarea', {
      rows: 4,
      maxlength: '500',
      placeholder: 'I think this is mine — it has a scratch near the bottom.'
    });
    const messageCount = el('span', { class: 'field__counter mono', text: '0 / 500' });
    messageInput.addEventListener('input', () => {
      messageCount.textContent = `${messageInput.value.trim().length} / 500`;
    });

    const secretInput = item.has_secret
      ? el('input', { type: 'text', maxlength: '200', placeholder: 'Something only the owner would know' })
      : null;
    const honeypot = el('input', { type: 'text', id: 'claim-website', autocomplete: 'off', tabindex: '-1' });
    const errorNode = el('p', { class: 'form__error', role: 'alert' });

    const form = el(
      'form',
      { class: 'form form--claim', novalidate: true },
      field({ name: 'claimant_name', label: 'Your name', optional: true, hint: 'Shown to the poster only.', control: nameInput }),
      field({
        name: 'message',
        label: 'Message',
        hint: 'Say enough to be recognised, not enough to overshare.',
        control: messageInput,
        aside: messageCount
      }),
      contactWarning(messageInput),
      secretInput
        ? field({
            name: 'secret_answer',
            label: 'Describe something only the owner would know',
            hint: 'The poster set a private detail. Only they will see your answer.',
            control: secretInput
          })
        : null,
      el('p', { class: 'claim__help', text: CLAIM_HELP }),
      el(
        'div',
        { class: 'hp', 'aria-hidden': 'true' },
        el('label', { for: 'claim-website', text: 'Website' }),
        honeypot
      ),
      errorNode,
      el(
        'div',
        { class: 'form__actions form__actions--row' },
        el('button', { type: 'submit', class: 'btn btn--primary' }, 'Send privately'),
        el('button', { type: 'button', class: 'btn btn--quiet', text: 'Never mind', on: { click: () => panel.replaceChildren(...introAgain()) } })
      )
    );

    function introAgain() {
      const button = el('button', { type: 'button', class: 'btn btn--primary btn--wide' }, icon('check', 16), prompt);
      button.addEventListener('click', () => panel.replaceChildren(buildForm()));
      return [
        el('h2', { class: 'claim__title', text: title }),
        el('p', { class: 'claim__lede', text: lede }),
        button,
        el('p', { class: 'claim__fine mono', text: 'Private by default. No contact details collected.' })
      ];
    }

    function validate() {
      const errors = {};
      if (nameInput.value.trim().length > 40) errors.claimant_name = 'Keep your name under 40 characters.';
      const message = messageInput.value.trim();
      if (message.length < 10) errors.message = 'Write at least 10 characters — say what you think it is.';
      else if (message.length > 500) errors.message = 'Keep it under 500 characters.';
      if (secretInput && secretInput.value.trim().length < 3) {
        errors.secret_answer = 'The poster needs this to check it is really yours.';
      }
      return errors;
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      formError(form, '');
      const errors = validate();
      if (Object.keys(errors).length) {
        setFormErrors(form, errors);
        return;
      }

      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      submit.textContent = 'Sending…';

      try {
        const created = await api.createClaim(item.id, {
          claimant_name: nameInput.value.trim(),
          message: messageInput.value.trim(),
          secret_answer: secretInput ? secretInput.value.trim() : '',
          website: honeypot.value
        });
        saveClaim({
          token: created.claimant_token,
          id: created.claim_id,
          item_id: item.id,
          item_name: item.name,
          ticket: item.ticket
        });
        showClaimSent(panel, item, created);
        document.title = `Your claim on ${item.ticket} · Claimcheck`;
      } catch (error) {
        if (error instanceof ApiError && Object.keys(error.fields).length) {
          setFormErrors(form, error.fields);
        }
        formError(form, error.message);
        submit.disabled = false;
        submit.textContent = 'Send privately';
      }
    });

    return form;
  }
}

function showClaimSent(panel, item, created) {
  const threadUrl = `${location.origin}${location.pathname}#/thread/${created.claimant_token}`;
  panel.replaceChildren(
    el(
      'div',
      { class: 'claim__done' },
      el('p', { class: 'eyebrow', text: 'Message sent' }),
      el('h2', { class: 'claim__done-title', text: `Over to ${item.display_name}.` }),
      el('p', { class: 'prose', text: 'Your message went straight to the poster. No phone numbers changed hands.' }),
      copyLine(threadUrl, { note: 'Save this link. It is how you get back to the conversation.' }),
      el(
        'div',
        { class: 'claim__done-actions' },
        el('a', { class: 'btn btn--primary', href: `#/thread/${created.claimant_token}` }, 'Open the thread'),
        el('a', { class: 'btn btn--ghost', href: '#/' }, 'Back to the board')
      )
    )
  );
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
