import QRCode from 'qrcode';
import { api } from '../api';
import { ApiError, errorMessage } from '../errors';
import { fullUrl, pluralize, shortUrl, timeAgo } from '../format';
import type { Link } from '../types';
import { button, confirmAction, el, icon, setButtonBusy, toast } from '../ui';

export interface LinksController {
  openCreate(): void;
}

const FALLBACK_MESSAGES: Record<string, string> = {
  invalid_slug: 'Custom slugs use lowercase letters, numbers and dashes (1–64 characters).',
  reserved_slug: 'That slug is reserved. Try another one.',
  invalid_target: "The destination must start with http:// or https:// and can't point back to go.seesunilag.com.",
  slug_taken: 'That slug is taken. Try another one.',
  not_found: "That link doesn't exist anymore. Refresh the list.",
};

function friendlyError(error: unknown): string {
  if (error instanceof ApiError) {
    return FALLBACK_MESSAGES[error.code] ?? error.message;
  }
  return errorMessage(error);
}

export function mountLinks(container: HTMLElement): LinksController {
  let links: Link[] = [];
  let query = '';
  let loadToken = 0;
  let debounceTimer: number | undefined;
  let flashSlug: string | null = null;

  // --- Header -------------------------------------------------------------
  const sub = el('p', { class: 'view-sub' }, 'Loading links…');

  // --- Search -------------------------------------------------------------
  const searchInput = el('input', {
    type: 'search',
    class: 'search-input',
    placeholder: 'Search slug or target',
    'aria-label': 'Search links by slug or target',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const searchBox = el('div', { class: 'search' }, icon('search'), searchInput);

  // --- List ---------------------------------------------------------------
  const list = el('div', { class: 'link-list' });
  const loadingMsg = el('p', { class: 'state-msg' }, 'Loading links…');
  list.append(loadingMsg);

  // --- Create form --------------------------------------------------------
  const slugInput = el('input', {
    id: 'new-slug',
    class: 'input',
    type: 'text',
    inputmode: 'url',
    placeholder: 'leave blank for a random one',
    autocomplete: 'off',
    maxlength: '64',
    spellcheck: 'false',
    'aria-describedby': 'new-slug-help',
  });
  const targetInput = el('input', {
    id: 'new-target',
    class: 'input',
    type: 'url',
    inputmode: 'url',
    placeholder: 'https://forms.gle/…',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const previewSlug = el('span', { class: 'preview-slug is-random' }, 'random');
  const preview = el(
    'p',
    { class: 'preview', 'aria-live': 'polite' },
    'Short link: ',
    el('strong', { class: 'mono' }, 'go.seesunilag.com/', previewSlug),
  );
  const createError = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const createSubmit = button('Create link', { variant: 'primary', type: 'submit' });
  const createCancel = button('Cancel', { variant: 'ghost' });

  const createForm = el(
    'form',
    { class: 'card create-card', hidden: true, novalidate: true, 'aria-labelledby': 'create-title' },
    el(
      'div',
      { class: 'create-head' },
      el('h2', { class: 'card-title', id: 'create-title' }, 'New link'),
      button('Close', {
        variant: 'ghost',
        size: 'sm',
        icon: 'x',
        iconOnly: true,
        title: 'Close',
        onClick: () => closeCreate(),
      }),
    ),
    el(
      'div',
      { class: 'create-grid' },
      el(
        'div',
        { class: 'field' },
        el(
          'label',
          { for: 'new-slug' },
          'Custom slug ',
          el('span', { class: 'optional' }, 'optional'),
        ),
        el(
          'div',
          { class: 'input-prefix' },
          el('span', { class: 'prefix mono' }, 'go.seesunilag.com/'),
          slugInput,
        ),
        el(
          'p',
          { class: 'field-help', id: 'new-slug-help' },
          'Lowercase letters, numbers and dashes. Reserved words like admin or api are blocked.',
        ),
      ),
      el(
        'div',
        { class: 'field' },
        el('label', { for: 'new-target' }, 'Destination URL'),
        targetInput,
        el('p', { class: 'field-help' }, 'Start with http:// or https://.'),
      ),
    ),
    preview,
    createError,
    el('div', { class: 'form-actions' }, createSubmit, createCancel),
  );

  function updatePreview(): void {
    const value = slugInput.value.trim().toLowerCase();
    if (value === '') {
      previewSlug.textContent = 'random';
      previewSlug.classList.add('is-random');
    } else {
      previewSlug.textContent = value;
      previewSlug.classList.remove('is-random');
    }
  }

  function resetCreate(): void {
    createForm.reset();
    previewSlug.textContent = 'random';
    previewSlug.classList.add('is-random');
    hideCreateError();
    slugInput.removeAttribute('aria-invalid');
    targetInput.removeAttribute('aria-invalid');
  }

  function openCreate(): void {
    createCardOpen();
    createForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    targetInput.focus({ preventScroll: true });
  }

  function createCardOpen(): void {
    createForm.hidden = false;
    createForm.classList.remove('is-entering');
    void createForm.offsetWidth; // restart the entrance transition
    createForm.classList.add('is-entering');
  }

  function closeCreate(): void {
    createForm.hidden = true;
    resetCreate();
  }

  function showCreateError(message: string): void {
    createError.textContent = message;
    createError.hidden = false;
  }

  function hideCreateError(): void {
    createError.hidden = true;
    createError.textContent = '';
  }

  // --- Header + wiring ----------------------------------------------------
  const newBtn = button('New link', {
    variant: 'primary',
    icon: 'plus',
    onClick: () => openCreate(),
  });

  const head = el(
    'header',
    { class: 'view-head' },
    el('div', { class: 'view-heading' }, el('h1', { class: 'view-title' }, 'Links'), sub),
    newBtn,
  );

  container.append(head, el('div', { class: 'toolbar' }, searchBox), createForm, list);

  // --- Events -------------------------------------------------------------
  slugInput.addEventListener('input', () => {
    // Custom slugs are saved lowercase (PRD A2b): show that as they type.
    const lowered = slugInput.value.toLowerCase();
    if (lowered !== slugInput.value) {
      const start = slugInput.selectionStart;
      slugInput.value = lowered;
      if (start !== null) slugInput.setSelectionRange(start, start);
    }
    updatePreview();
  });

  createCancel.addEventListener('click', () => closeCreate());

  createForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideCreateError();
    slugInput.removeAttribute('aria-invalid');
    targetInput.removeAttribute('aria-invalid');

    const target = targetInput.value.trim();
    if (target === '') {
      showCreateError('Enter the destination URL.');
      targetInput.setAttribute('aria-invalid', 'true');
      targetInput.focus();
      return;
    }

    setButtonBusy(createSubmit, true, 'Creating…');
    createCancel.disabled = true;
    try {
      const created = await api.createLink({
        slug: slugInput.value.trim() || undefined,
        target,
      });
      toast(`Created ${shortUrl(created.slug)}`);
      query = '';
      searchInput.value = '';
      closeCreate();
      flashSlug = created.slug;
      await load();
      const node = list.querySelector(`[data-slug="${CSS.escape(created.slug)}"]`);
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (error) {
      showCreateError(friendlyError(error));
      if (error instanceof ApiError) {
        if (
          error.code === 'invalid_slug' ||
          error.code === 'reserved_slug' ||
          error.code === 'slug_taken'
        ) {
          slugInput.setAttribute('aria-invalid', 'true');
          slugInput.focus();
        } else if (error.code === 'invalid_target') {
          targetInput.setAttribute('aria-invalid', 'true');
          targetInput.focus();
        }
      }
    } finally {
      setButtonBusy(createSubmit, false, 'Create link');
      createCancel.disabled = false;
    }
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void load();
    }, 180);
  });

  // --- Data loading -------------------------------------------------------
  async function load(): Promise<void> {
    const token = ++loadToken;
    if (links.length === 0) {
      list.replaceChildren(el('p', { class: 'state-msg' }, 'Loading links…'));
    } else {
      list.classList.add('is-loading');
    }
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api.listLinks(query.trim() || undefined);
      if (token !== loadToken) return;
      links = data;
      renderList();
      updateSub();
    } catch (error) {
      if (token !== loadToken) return;
      renderListError(friendlyError(error));
      sub.textContent = 'Could not load links';
    } finally {
      if (token === loadToken) {
        list.classList.remove('is-loading');
        list.removeAttribute('aria-busy');
      }
    }
  }

  function updateSub(): void {
    const disabled = links.filter((link) => link.disabled).length;
    const q = query.trim();
    const base = q
      ? `${pluralize(links.length, 'link')} matching “${q}”`
      : pluralize(links.length, 'link');
    sub.textContent = disabled > 0 ? `${base} · ${disabled} disabled` : base;
  }

  function replaceLink(updated: Link): void {
    links = links.map((link) => (link.slug === updated.slug ? updated : link));
    renderList();
    updateSub();
  }

  function renderList(): void {
    const flash = flashSlug;
    flashSlug = null;
    list.replaceChildren();

    if (links.length === 0) {
      const q = query.trim();
      if (q) {
        list.append(
          el(
            'div',
            { class: 'card state-card' },
            el('h2', { class: 'state-title' }, 'No links match your search'),
            el('p', { class: 'state-text' }, `Nothing matches “${q}”.`),
            button('Clear search', {
              variant: 'ghost',
              onClick: () => {
                searchInput.value = '';
                query = '';
                void load();
                searchInput.focus();
              },
            }),
          ),
        );
      } else {
        list.append(
          el(
            'div',
            { class: 'card state-card' },
            el('h2', { class: 'state-title' }, 'No links yet'),
            el(
              'p',
              { class: 'state-text' },
              'Create the first short link for a form, group invite or event page.',
            ),
            button('Create the first link', {
              variant: 'primary',
              icon: 'plus',
              onClick: () => openCreate(),
            }),
          ),
        );
      }
      return;
    }

    for (const link of links) {
      list.append(renderLinkCard(link, link.slug === flash));
    }
  }

  function renderListError(message: string): void {
    list.replaceChildren(
      el(
        'div',
        { class: 'card state-card' },
        el('h2', { class: 'state-title' }, "Couldn't load links"),
        el('p', { class: 'state-text' }, message),
        button('Try again', { variant: 'primary', onClick: () => void load() }),
      ),
    );
  }

  function renderLinkCard(link: Link, isNew: boolean): HTMLElement {
    const card = el('article', {
      class: `card link-card${isNew ? ' is-new' : ''}${link.disabled ? ' is-disabled' : ''}`,
      'data-slug': link.slug,
      'aria-label': `Link ${link.slug}`,
    });

    const badge = el('span', { class: 'badge ' + (link.disabled ? 'badge-off' : 'badge-on') }, link.disabled ? 'Disabled' : 'Enabled');

    const targetNode = /^https?:\/\//i.test(link.target)
      ? el(
          'a',
          {
            class: 'target-url mono',
            href: link.target,
            target: '_blank',
            rel: 'noopener noreferrer',
            title: link.target,
          },
          link.target,
        )
      : el('span', { class: 'target-url mono', title: link.target }, link.target);

    const targetRow = el(
      'div',
      { class: 'link-target' },
      el('span', { class: 'target-label' }, 'Goes to'),
      targetNode,
    );

    const meta = el(
      'dl',
      { class: 'link-meta' },
      el(
        'div',
        { class: 'meta-item' },
        el('dt', {}, 'Clicks'),
        el('dd', { class: 'meta-strong' }, String(link.clicks)),
      ),
      el('div', { class: 'meta-item' }, el('dt', {}, 'Last click'), el('dd', {}, timeAgo(link.last_click))),
      el(
        'div',
        { class: 'meta-item meta-item-wide' },
        el('dt', {}, 'Created by'),
        el('dd', { title: link.created_by }, link.created_by),
      ),
    );

    const actions = el(
      'div',
      { class: 'link-actions' },
      button('Copy', { size: 'sm', icon: 'copy', onClick: () => void copyLink(link) }),
      button('QR', { size: 'sm', icon: 'qr', onClick: () => void openQr(link) }),
      button('Edit', { size: 'sm', icon: 'edit', onClick: () => startEdit(targetRow, link) }),
      link.disabled
        ? button('Enable', {
            size: 'sm',
            icon: 'refresh',
            onClick: () => void setDisabled(link, false),
          })
        : button('Disable', {
            size: 'sm',
            icon: 'ban',
            className: 'link-disable',
            onClick: () => void setDisabled(link, true),
          }),
    );

    card.append(
      el(
        'div',
        { class: 'link-top' },
        el(
          'div',
          { class: 'link-id' },
          el('h2', { class: 'link-slug mono' }, link.slug),
          el('p', { class: 'link-url mono' }, shortUrl(link.slug)),
        ),
        badge,
      ),
      targetRow,
      meta,
      actions,
    );
    return card;
  }

  // --- Actions ------------------------------------------------------------
  async function copyLink(link: Link): Promise<void> {
    const text = fullUrl(link.slug);
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      const area = el('textarea', { class: 'sr-only', 'aria-hidden': 'true', readonly: true });
      area.value = text;
      document.body.append(area);
      area.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      area.remove();
    }
    if (copied) {
      toast(`Copied ${shortUrl(link.slug)}`);
    } else {
      toast(`Couldn't copy. The link is ${shortUrl(link.slug)}`, 'error');
    }
  }

  async function setDisabled(link: Link, disabled: boolean): Promise<void> {
    if (disabled) {
      const ok = await confirmAction({
        title: `Disable ${link.slug}?`,
        message:
          'Anyone opening this short link will see the 404 page. You can re-enable it at any time.',
        confirmLabel: 'Disable link',
        tone: 'danger',
      });
      if (!ok) return;
    }
    try {
      const updated = await api.updateLink(link.slug, { disabled });
      replaceLink(updated);
      toast(
        updated.disabled
          ? `${shortUrl(updated.slug)} disabled`
          : `${shortUrl(updated.slug)} enabled`,
      );
    } catch (error) {
      toast(friendlyError(error), 'error');
    }
  }

  function startEdit(targetRow: HTMLElement, link: Link): void {
    const input = el('input', {
      type: 'url',
      class: 'input',
      value: link.target,
      inputmode: 'url',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-label': `New destination for ${link.slug}`,
    });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const save = button('Save', { variant: 'primary', size: 'sm', type: 'submit' });
    const cancel = button('Cancel', { variant: 'ghost', size: 'sm' });
    const form = el(
      'form',
      { class: 'edit-form', novalidate: true },
      el('div', { class: 'edit-row' }, input, save, cancel),
      error,
    );

    cancel.addEventListener('click', () => renderList());
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.hidden = true;
      const value = input.value.trim();
      if (value === '') {
        error.textContent = 'Enter a destination URL.';
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      save.disabled = true;
      cancel.disabled = true;
      input.disabled = true;
      const label = save.querySelector('.btn-label');
      if (label) label.textContent = 'Saving…';
      try {
        const updated = await api.updateLink(link.slug, { target: value });
        replaceLink(updated);
        toast('Destination updated');
      } catch (err) {
        save.disabled = false;
        cancel.disabled = false;
        input.disabled = false;
        if (label) label.textContent = 'Save';
        error.textContent = friendlyError(err);
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
    });

    targetRow.replaceWith(form);
    input.focus();
    input.select();
  }

  async function openQr(link: Link): Promise<void> {
    const qrImage = el('img', {
      class: 'qr-image',
      alt: `QR code for ${shortUrl(link.slug)}`,
      width: '260',
      height: '260',
    });
    const qrWrap = el('div', { class: 'qr-wrap' }, el('p', { class: 'state-msg' }, 'Generating QR code…'));
    const download = el(
      'a',
      { class: 'btn btn-primary is-disabled', 'aria-disabled': 'true' },
      icon('qr'),
      el('span', { class: 'btn-label' }, 'Download PNG'),
    );
    download.addEventListener('click', (event) => {
      if (download.getAttribute('aria-disabled') === 'true') event.preventDefault();
    });
    const closeBtn = button('Close', { variant: 'ghost', onClick: () => dialog.close() });
    const dialog = el(
      'dialog',
      { class: 'dialog dialog-qr', 'aria-label': `QR code for ${shortUrl(link.slug)}` },
      el(
        'div',
        { class: 'dialog-card qr-card' },
        el(
          'div',
          { class: 'qr-head' },
          el(
            'div',
            {},
            el('h2', { class: 'dialog-title' }, 'QR code'),
            el('p', { class: 'dialog-text mono' }, shortUrl(link.slug)),
          ),
          button('Close', {
            variant: 'ghost',
            icon: 'x',
            iconOnly: true,
            title: 'Close',
            onClick: () => dialog.close(),
          }),
        ),
        qrWrap,
        el('div', { class: 'qr-actions' }, download, closeBtn),
      ),
    );
    dialog.addEventListener('close', () => dialog.remove());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.body.append(dialog);
    dialog.showModal();

    try {
      const dataUrl = await QRCode.toDataURL(fullUrl(link.slug), {
        width: 1024,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#01221a', light: '#ffffff' },
      });
      qrImage.src = dataUrl;
      qrWrap.replaceChildren(qrImage);
      download.setAttribute('href', dataUrl);
      download.setAttribute('download', `sees-link-${link.slug}.png`);
      download.setAttribute('aria-disabled', 'false');
      download.classList.remove('is-disabled');
    } catch {
      qrWrap.replaceChildren(
        el('p', { class: 'form-error' }, "Couldn't generate the QR code. Try again."),
      );
    }
  }

  updatePreview();
  void load();

  return { openCreate };
}
