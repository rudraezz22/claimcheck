import { api, ApiError } from '../api.js';
import {
  el,
  icon,
  field,
  setFormErrors,
  formError,
  resizePhoto,
  copyLine,
  matchesPanel,
  fact,
  humanWhen,
  renderChrome,
  savePost,
  CATEGORIES,
  LOCATIONS
} from '../ui.js';

const MIN_DESC = 20;
const MAX_DESC = 300;

const pad = (value) => String(value).padStart(2, '0');
function localInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export async function render(root, params, query) {
  document.title = 'Report an item · Claimcheck';

  let type = query.get('type') === 'found' ? 'found' : 'lost';
  let photo = null;

  const nameInput = el('input', { type: 'text', maxlength: '80', placeholder: 'Blue steel water bottle', autocomplete: 'off' });
  const categorySelect = el(
    'select',
    {},
    el('option', { value: '', selected: true, disabled: true, text: 'Choose a category' }),
    CATEGORIES.map((category) => el('option', { value: category, text: category }))
  );
  const locationInput = el('input', {
    type: 'text',
    maxlength: '80',
    placeholder: 'Library',
    autocomplete: 'off'
  });
  locationInput.setAttribute('list', 'location-suggestions');
  const locationList = el('datalist', { id: 'location-suggestions' }, LOCATIONS.map((place) => el('option', { value: place })));

  const now = localInputValue(new Date());
  const dateInput = el('input', { type: 'datetime-local', value: now, max: now });

  const descInput = el('textarea', {
    rows: 4,
    maxlength: String(MAX_DESC),
    placeholder: 'Blue steel bottle, small dent near the bottom, white sticker on the lid.'
  });
  const descCount = el('span', { class: 'field__counter mono', text: `0 / ${MAX_DESC}` });
  descInput.addEventListener('input', () => {
    descCount.textContent = `${descInput.value.trim().length} / ${MAX_DESC}`;
  });

  const secretInput = el('input', { type: 'text', maxlength: '200', placeholder: 'Name scratched under the base' });
  const secretField = field({
    name: 'secret_detail',
    label: 'Secret detail',
    optional: true,
    hint: "Something only the real owner would know, e.g. a sticker on the lid. It is never shown publicly.",
    control: secretInput
  });

  const displayInput = el('input', { type: 'text', maxlength: '40', placeholder: 'Anonymous', autocomplete: 'name' });
  const honeypot = el('input', { type: 'text', id: 'website', autocomplete: 'off', tabindex: '-1' });
  const formErrorNode = el('p', { class: 'form__error', role: 'alert' });

  /* ------------------------------------------------------------------ photo */

  const photoInput = el('input', { type: 'file', id: 'photo', accept: 'image/*', capture: 'environment', class: 'sr-only' });
  const photoImg = el('img', { class: 'photo__img', alt: 'Selected photo preview' });
  photoImg.hidden = true;
  const photoMeta = el('p', { class: 'photo__meta mono' });
  const photoRemove = el('button', { type: 'button', class: 'btn btn--ghost btn--small' }, icon('x'), 'Remove');
  const photoPreview = el('div', { class: 'photo__preview' }, photoImg, el('div', { class: 'photo__preview-side' }, photoMeta, photoRemove));
  photoPreview.hidden = true;
  const photoError = el('p', { class: 'field__error', dataset: { errorFor: 'photo' }, role: 'alert' });
  const photoLabel = el('span', { class: 'photo__pick-label', text: 'Add a photo' });
  const photoPick = el(
    'label',
    { class: 'photo__pick', for: 'photo' },
    icon('camera', 18),
    photoLabel,
    el('span', { class: 'photo__pick-hint', text: 'JPG or PNG. We shrink it before it leaves your phone.' })
  );

  const photoBlock = el(
    'div',
    { class: 'field field--photo' },
    el(
      'div',
      { class: 'field__top' },
      el('span', { class: 'field__label', text: 'Photo' }),
      el('span', { class: 'field__optional', text: 'Optional' })
    ),
    el('div', { class: 'photo' }, photoInput, photoPick, photoPreview),
    el('p', { class: 'field__hint', text: 'Helps someone recognise it. Skip faces and name tags.' }),
    photoError
  );

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;
    photoError.textContent = '';
    photoLabel.textContent = 'Shrinking photo…';
    try {
      const result = await resizePhoto(file);
      photo = result.dataUrl;
      photoImg.src = photo;
      photoImg.hidden = false;
      photoMeta.textContent = `${Math.round(result.bytes / 1024)} KB · resized to 800px wide`;
      photoPreview.hidden = false;
      photoPick.hidden = true;
    } catch (error) {
      photoError.textContent = error.message;
      photoInput.value = '';
    } finally {
      photoLabel.textContent = 'Add a photo';
    }
  });

  photoRemove.addEventListener('click', () => {
    photo = null;
    photoInput.value = '';
    photoImg.hidden = true;
    photoImg.removeAttribute('src');
    photoPreview.hidden = true;
    photoPick.hidden = false;
    photoError.textContent = '';
  });

  /* ------------------------------------------------------------ type toggle */

  const typeOptions = [makeTypeOption('lost', 'LOST', 'I lost something'), makeTypeOption('found', 'FOUND', 'I found something')];
  const submitLabel = el('span', { text: 'Issue lost ticket' });

  function makeTypeOption(value, label, note) {
    const button = el(
      'button',
      { type: 'button', class: `typebtn typebtn--${value}`, 'aria-pressed': String(type === value) },
      el('span', { class: 'typebtn__label', text: label })
    );
    button.addEventListener('click', () => {
      type = value;
      syncType();
    });
    const wrapper = el('div', { class: 'type-option' }, button, el('p', { class: 'typebtn__note', text: note }));
    return { value, button, wrapper };
  }

  function syncType() {
    typeOptions.forEach((option) => {
      option.button.setAttribute('aria-pressed', String(type === option.value));
      option.wrapper.classList.toggle('is-selected', type === option.value);
    });
    secretField.hidden = type !== 'found';
    submitLabel.textContent = type === 'found' ? 'Issue found ticket' : 'Issue lost ticket';
  }

  /* ------------------------------------------------------------------- form */

  const form = el(
    'form',
    { class: 'form', novalidate: true },
    el(
      'div',
      { class: 'form__section' },
      el('div', { class: 'type-toggle', role: 'group', 'aria-label': 'Is this something you lost or found?' }, typeOptions.map((option) => option.wrapper)),
      field({ name: 'name', label: 'Item name', control: nameInput }),
      field({ name: 'category', label: 'Category', control: categorySelect }),
      field({ name: 'location', label: 'Location', control: locationInput }),
      locationList,
      field({
        name: 'event_time',
        label: 'Date & time',
        hint: 'When did you lose it or find it? Roughly is fine.',
        control: dateInput
      })
    ),
    el(
      'div',
      { class: 'form__section' },
      el('h2', { class: 'form__heading', text: 'What does it look like?' }),
      field({
        name: 'description',
        label: 'Short description',
        hint: "Colour, brand, stickers, scratches, what's inside.",
        control: descInput,
        aside: descCount
      }),
      photoBlock,
      secretField
    ),
    el(
      'div',
      { class: 'form__section' },
      el('h2', { class: 'form__heading', text: 'Who is reporting it?' }),
      field({
        name: 'display_name',
        label: 'Your name',
        optional: true,
        hint: 'Shown on your ticket. Leave it blank to stay anonymous.',
        control: displayInput
      })
    ),
    el(
      'div',
      { class: 'hp', 'aria-hidden': 'true' },
      el('label', { for: 'website', text: 'Website' }),
      honeypot
    ),
    formErrorNode,
    el(
      'div',
      { class: 'form__actions' },
      el('button', { type: 'submit', class: 'btn btn--primary btn--wide' }, submitLabel),
      el('p', { class: 'form__fine mono', text: 'No phone numbers. No emails. Just a ticket.' })
    )
  );

  function validate() {
    const errors = {};
    if (nameInput.value.trim().length < 2) errors.name = "Give it a name. 'Blue bottle' is enough.";
    if (!categorySelect.value) errors.category = 'Choose the closest category.';
    if (locationInput.value.trim().length < 2) errors.location = "Where did it happen? 'Library' works.";
    if (!dateInput.value) {
      errors.event_time = 'Pick the date and time this happened.';
    } else if (new Date(dateInput.value).getTime() > Date.now() + 60000) {
      errors.event_time = "That date is in the future. Time travel isn't supported.";
    }
    const description = descInput.value.trim();
    if (description.length < MIN_DESC) errors.description = 'A few more words, please — at least 20 characters.';
    else if (description.length > MAX_DESC) errors.description = "That's over 300 characters. Trim it a little.";
    if (displayInput.value.trim().length > 40) errors.display_name = 'Keep your name under 40 characters.';
    return errors;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError(form, '');
    const errors = validate();
    if (Object.keys(errors).length) {
      setFormErrors(form, errors);
      formError(form, 'A couple of things need another look.');
      return;
    }

    const draft = {
      type,
      name: nameInput.value.trim(),
      category: categorySelect.value,
      location: locationInput.value.trim(),
      event_time: new Date(dateInput.value).toISOString(),
      description: descInput.value.trim(),
      photo,
      secret_detail: type === 'found' ? secretInput.value.trim() : '',
      display_name: displayInput.value.trim(),
      website: honeypot.value
    };

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    submitLabel.textContent = 'Issuing ticket…';

    try {
      const created = await api.createItem(draft);
      savePost({
        token: created.manage_token,
        id: created.id,
        name: draft.name,
        type: draft.type,
        ticket: created.ticket
      });
      showIssued(root, created, draft);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) {
        setFormErrors(form, error.fields);
      }
      formError(form, error.message);
      submit.disabled = false;
      syncType();
    }
  });

  syncType();

  const back = el('a', { class: 'backlink', href: '#/' }, icon('arrow', 14), 'Back to the board');
  const intro = el(
    'header',
    { class: 'page-head' },
    el('p', { class: 'eyebrow', text: 'New ticket' }),
    el('h1', { class: 'page-title' }, 'What went ', el('em', { text: 'missing?' })),
    el('p', { class: 'page-lede', text: 'Two minutes now saves a week of wondering. Only the details below are shown publicly.' })
  );

  root.append(el('div', { class: 'wrap post' }, back, intro, form));
}

function showIssued(root, created, draft) {
  const manageUrl = `${location.origin}${location.pathname}#/manage/${created.manage_token}`;

  const matches = created.matches && created.matches.length
    ? matchesPanel(created.matches, {
        title: 'Possible matches',
        note: 'The other half of your ticket might already be here.'
      })
    : null;

  const screen = el(
    'section',
    { class: 'wrap issue' },
    el(
      'div',
      { class: 'issue__ticket' },
      el(
        'div',
        { class: `issue__band issue__band--${draft.type}` },
        el('span', { class: 'mono issue__band-number', text: created.ticket }),
        el('span', { class: 'issue__band-type mono', text: draft.type.toUpperCase() })
      ),
      el(
        'div',
        { class: 'issue__body' },
        el('p', { class: 'eyebrow', text: 'Ticket issued' }),
        el('h1', { class: 'issue__name', text: draft.name }),
        el('p', { class: 'issue__note', text: 'Keep this half. The other half is how it finds its way back.' }),
        el(
          'dl',
          { class: 'facts facts--row' },
          fact('Category', draft.category),
          fact('Location', draft.location),
          fact('When', humanWhen(draft.event_time))
        )
      )
    ),
    el(
      'div',
      { class: 'issue__link' },
      el('h2', { class: 'issue__link-title', text: 'Your private manage link' }),
      copyLine(manageUrl),
      el('p', {
        class: 'warn',
        text: "Save this link. It's the only way to manage this post. We don't store your contact details."
      })
    ),
    matches,
    el(
      'div',
      { class: 'issue__actions' },
      el('a', { class: 'btn btn--primary', href: '#/mine' }, 'Go to my posts'),
      el('a', { class: 'btn btn--ghost', href: '#/' }, 'Back to the board')
    )
  );

  root.replaceChildren(screen);
  renderChrome();
  document.title = `${created.ticket} issued · Claimcheck`;
  window.scrollTo({ top: 0 });
}
