import QRCode from 'qrcode';
import { api } from '../api';
import { ApiError, errorMessage } from '../errors';
import { formatCount, formatDate, fullUrl, pluralize, shortUrl, timeAgo } from '../format';
import type { IconName } from '../icons';
import type { Link } from '../types';
import {
  button,
  closePopover,
  confirmAction,
  creatorBadge,
  el,
  icon,
  openPopover,
  positionFloating,
  setButtonBusy,
  skeletonLine,
  toast,
  type PopoverHandle,
} from '../ui';

export interface LinksController {
  openCreate(): void;
}

const FALLBACK_MESSAGES: Record<string, string> = {
  invalid_slug: 'Custom slugs use lowercase letters, numbers and dashes (1–64 characters).',
  reserved_slug: 'That slug is reserved. Try another one.',
  invalid_target:
    "The destination must start with http:// or https://, be 2,048 characters or fewer, and can't point back to go.seesunilag.com.",
  slug_taken: 'That slug is taken. Try another one.',
  not_found: "That link doesn't exist anymore. Refresh the list.",
};

const TABLE_QUERY = '(min-width: 1230px)';
const SHEET_QUERY = '(max-width: 900px)';
const PAGE_SIZE = 50;

function isSheetViewport(): boolean {
  return window.matchMedia(SHEET_QUERY).matches;
}

function friendlyError(error: unknown): string {
  if (error instanceof ApiError) {
    return FALLBACK_MESSAGES[error.code] ?? error.message;
  }
  return errorMessage(error);
}

function targetNode(target: string, className: string): HTMLElement {
  if (/^https?:\/\//i.test(target)) {
    return el(
      'a',
      {
        class: className,
        href: target,
        target: '_blank',
        rel: 'noopener noreferrer',
        title: target,
      },
      target,
    );
  }
  return el('span', { class: className, title: target }, target);
}

export function mountLinks(container: HTMLElement): LinksController {
  let links: Link[] = [];
  let query = '';
  let visibleCount = PAGE_SIZE;
  let loadToken = 0;
  let debounceTimer: number | undefined;
  let flashSlug: string | null = null;
  let openMenu: PopoverHandle | null = null;
  // Card stats start collapsed; remember which slugs the user opened so a
  // list refresh or search keeps them open.
  const expandedMeta = new Set<string>();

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

  // --- Create dialog (modal on desktop, bottom sheet on mobile) -----------
  const slugInput = el('input', {
    id: 'new-slug',
    class: 'input',
    type: 'text',
    inputmode: 'url',
    placeholder: 'leave blank',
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
    maxlength: '2048',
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
    {
      class: 'dialog-card create-form',
      novalidate: true,
      'aria-labelledby': 'create-title',
    },
    el('div', { class: 'sheet-handle', 'aria-hidden': 'true' }),
    el(
      'div',
      { class: 'create-head' },
      el('h2', { class: 'dialog-title', id: 'create-title' }, 'New link'),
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
    el('div', { class: 'form-actions' }, createCancel, createSubmit),
  );

  const createDialog = el(
    'dialog',
    { class: 'dialog sheet-dialog dialog-create', 'aria-labelledby': 'create-title' },
    createForm,
  );

  let createBusy = false;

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
    resetCreate();
    if (!createDialog.open) createDialog.showModal();
    if (!isSheetViewport()) targetInput.focus({ preventScroll: true });
  }

  function closeCreate(): void {
    if (createDialog.open) createDialog.close();
  }

  function showCreateError(message: string): void {
    createError.textContent = message;
    createError.hidden = false;
  }

  function hideCreateError(): void {
    createError.hidden = true;
    createError.textContent = '';
  }

  createDialog.addEventListener('close', () => resetCreate());
  createDialog.addEventListener('click', (event) => {
    if (event.target === createDialog && !createBusy) closeCreate();
  });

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

  container.append(head, el('div', { class: 'toolbar' }, searchBox), createDialog, list);

  // --- Create events ------------------------------------------------------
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
    if (createBusy) return;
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

    createBusy = true;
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
      flashSlug = created.slug;
      closeCreate();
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
      createBusy = false;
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
      renderLinkSkeleton();
    } else {
      list.classList.add('is-loading');
    }
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api.listLinks(query.trim() || undefined);
      if (token !== loadToken) return;
      links = data;
      visibleCount = PAGE_SIZE;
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
    sub.textContent = disabled > 0 ? `${base} · ${formatCount(disabled)} disabled` : base;
  }

  function replaceLink(updated: Link): void {
    links = links.map((link) => (link.slug === updated.slug ? updated : link));
    renderList();
    updateSub();
  }

  function closeOpenMenu(): void {
    if (openMenu) openMenu.close();
    openMenu = null;
  }

  function badgeNode(link: Link): HTMLElement {
    return el(
      'span',
      { class: `badge ${link.disabled ? 'badge-off' : 'badge-on'}` },
      link.disabled ? 'Disabled' : 'Enabled',
    );
  }

  function copyButton(link: Link): HTMLButtonElement {
    return button('Copy', {
      size: 'sm',
      icon: 'copy',
      title: `Copy ${shortUrl(link.slug)}`,
      onClick: () => void copyLink(link),
    });
  }

  function menuButton(link: Link): HTMLButtonElement {
    const btn = button('More actions', {
      variant: 'ghost',
      size: 'sm',
      icon: 'more',
      iconOnly: true,
      title: `More actions for ${shortUrl(link.slug)}`,
      className: 'menu-trigger',
    });
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => toggleMenu(btn, link));
    return btn;
  }

  function renderList(): void {
    const flash = flashSlug;
    flashSlug = null;
    closePopover();
    openMenu = null;
    list.replaceChildren();
    list.classList.remove('is-cards', 'is-table');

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

    const visible = links.slice(0, visibleCount);
    if (desktopQuery.matches) {
      list.classList.add('is-table');
      list.append(renderTable(flash, visible));
    } else {
      list.classList.add('is-cards');
      for (const link of visible) {
        list.append(renderLinkCard(link, link.slug === flash));
      }
    }
    const more = renderMore();
    if (more) list.append(more);
  }

  function renderMore(): HTMLElement | null {
    if (links.length <= PAGE_SIZE) return null;
    const shown = Math.min(visibleCount, links.length);
    const allShown = shown >= links.length;
    const step = Math.min(PAGE_SIZE, links.length - shown);
    const footer = el(
      'div',
      { class: 'list-more' },
      el(
        'p',
        { class: 'list-more-text', role: 'status', tabindex: '-1' },
        allShown
          ? `All ${formatCount(links.length)} shown`
          : `Showing ${formatCount(shown)} of ${formatCount(links.length)}`,
      ),
    );
    if (!allShown) {
      footer.append(
        button(`Load ${formatCount(step)} more`, {
          variant: 'ghost',
          onClick: () => {
            visibleCount = Math.min(links.length, visibleCount + PAGE_SIZE);
            renderList();
            const next = list.querySelector<HTMLButtonElement>('.list-more .btn');
            const status = list.querySelector<HTMLElement>('.list-more-text');
            (next ?? status)?.focus({ preventScroll: true });
          },
        }),
      );
    }
    return footer;
  }

  function renderTableHead(): HTMLTableSectionElement {
    return el(
      'thead',
      {},
      el(
        'tr',
        {},
        el('th', { class: 'col-link', scope: 'col' }, 'Link'),
        el('th', { class: 'col-target', scope: 'col' }, 'Destination'),
        el('th', { class: 'col-clicks', scope: 'col' }, 'Clicks'),
        el('th', { class: 'col-last', scope: 'col' }, 'Last click'),
        el('th', { class: 'col-creator', scope: 'col' }, 'Created by'),
        el('th', { class: 'col-status', scope: 'col' }, 'Status'),
        el(
          'th',
          { class: 'col-actions', scope: 'col' },
          el('span', { class: 'sr-only' }, 'Actions'),
        ),
      ),
    );
  }

  function renderSkeletonCard(): HTMLElement {
    return el(
      'article',
      { class: 'card link-card link-skeleton', 'aria-hidden': 'true' },
      el(
        'div',
        { class: 'link-top' },
        el(
          'div',
          { class: 'link-id' },
          skeletonLine('sk-line-slug', 'sk-slug'),
          skeletonLine('sk-line-url', 'sk-url'),
        ),
        el(
          'div',
          { class: 'link-top-end' },
          el('span', { class: 'skeleton sk-badge' }),
          el('span', { class: 'skeleton sk-toggle' }),
        ),
      ),
      el(
        'div',
        { class: 'link-target' },
        skeletonLine('sk-line-label sk-target-label', 'sk-label'),
        skeletonLine('sk-line-target sk-target-value', 'sk-target'),
      ),
      el(
        'div',
        { class: 'link-actions' },
        el('span', { class: 'skeleton sk-button' }),
        el('span', { class: 'skeleton sk-button-icon' }),
      ),
    );
  }

  function renderSkeletonTableRow(): HTMLTableRowElement {
    return el(
      'tr',
      { class: 'link-row link-skeleton-row', 'aria-hidden': 'true' },
      el(
        'td',
        { class: 'col-link' },
        skeletonLine('sk-line-cell-slug', 'sk-cell-slug'),
        skeletonLine('sk-line-cell-short', 'sk-cell-short'),
      ),
      el(
        'td',
        { class: 'col-target' },
        skeletonLine('sk-line-cell-target', 'sk-cell-target'),
      ),
      el(
        'td',
        { class: 'col-clicks' },
        skeletonLine('sk-line-cell-count', 'sk-cell-count'),
      ),
      el(
        'td',
        { class: 'col-last' },
        skeletonLine('sk-line-cell-last', 'sk-cell-last'),
      ),
      el(
        'td',
        { class: 'col-creator' },
        el('span', { class: 'skeleton sk-table-creator' }),
      ),
      el(
        'td',
        { class: 'col-status' },
        el('span', { class: 'skeleton sk-table-badge' }),
      ),
      el(
        'td',
        { class: 'col-actions' },
        el(
          'div',
          { class: 'row-actions' },
          el('span', { class: 'skeleton sk-table-copy' }),
          el('span', { class: 'skeleton sk-table-icon' }),
        ),
      ),
    );
  }

  function renderLinkSkeleton(): void {
    closeOpenMenu();
    closePopover();
    openMenu = null;
    list.classList.remove('is-cards', 'is-table');
    const status = el(
      'span',
      { class: 'sr-only', role: 'status', 'aria-live': 'polite' },
      'Loading links…',
    );
    if (desktopQuery.matches) {
      list.classList.add('is-table');
      list.replaceChildren(
        status,
        el(
          'div',
          { class: 'table-wrap' },
          el(
            'table',
            { class: 'links-table link-skeleton-table', 'aria-hidden': 'true' },
            renderTableHead(),
            el(
              'tbody',
              {},
              ...[0, 1, 2, 3].map(() => renderSkeletonTableRow()),
            ),
          ),
        ),
      );
    } else {
      list.classList.add('is-cards');
      list.replaceChildren(
        status,
        ...[0, 1, 2, 3].map(() => renderSkeletonCard()),
      );
    }
  }

  function renderTable(flash: string | null, visible: Link[]): HTMLElement {
    const table = el(
      'table',
      { class: 'links-table' },
      renderTableHead(),
      el(
        'tbody',
        {},
        ...visible.map((link) => renderTableRow(link, link.slug === flash)),
      ),
    );
    return el('div', { class: 'table-wrap' }, table);
  }

  function renderTableRow(link: Link, isNew: boolean): HTMLTableRowElement {
    const row = el('tr', {
      class: `link-row${isNew ? ' is-new' : ''}${link.disabled ? ' is-disabled' : ''}`,
      'data-slug': link.slug,
      'aria-label': `Link ${link.slug}`,
    });
    const lastTitle = link.last_click
      ? `${timeAgo(link.last_click)} · ${formatDate(link.last_click)}`
      : 'Never clicked';
    row.append(
      el(
        'td',
        { class: 'col-link' },
        el('span', { class: 'cell-slug mono', title: link.slug }, link.slug),
        el(
          'span',
          { class: 'cell-short mono', title: shortUrl(link.slug) },
          shortUrl(link.slug),
        ),
      ),
      el('td', { class: 'col-target' }, targetNode(link.target, 'cell-target mono')),
      el(
        'td',
        { class: 'col-clicks' },
        el('span', { class: 'clicks-num' }, formatCount(link.clicks)),
      ),
      el(
        'td',
        { class: 'col-last' },
        el('span', { class: 'last-click', title: lastTitle }, timeAgo(link.last_click)),
      ),
      el('td', { class: 'col-creator' }, creatorBadge(link.created_by)),
      el('td', { class: 'col-status' }, badgeNode(link)),
      el(
        'td',
        { class: 'col-actions' },
        el('div', { class: 'row-actions' }, copyButton(link), menuButton(link)),
      ),
    );
    return row;
  }

  function renderLinkCard(link: Link, isNew: boolean): HTMLElement {
    const card = el('article', {
      class: `card link-card${isNew ? ' is-new' : ''}${link.disabled ? ' is-disabled' : ''}`,
      'data-slug': link.slug,
      'aria-label': `Link ${link.slug}`,
    });

    const lastTitle = link.last_click
      ? `${timeAgo(link.last_click)} · ${formatDate(link.last_click)}`
      : 'Never clicked';

    const metaId = `link-meta-${link.slug}`;
    const isExpanded = expandedMeta.has(link.slug);
    const meta = el(
      'dl',
      { class: 'link-meta', id: metaId, hidden: !isExpanded },
      el(
        'div',
        { class: 'meta-item' },
        el('dt', {}, 'Clicks'),
        el('dd', { class: 'meta-strong' }, formatCount(link.clicks)),
      ),
      el(
        'div',
        { class: 'meta-item' },
        el('dt', {}, 'Last click'),
        el('dd', { title: lastTitle }, timeAgo(link.last_click)),
      ),
      el(
        'div',
        { class: 'meta-item meta-item-wide meta-creator' },
        el('dt', {}, 'Created by'),
        el('dd', {}, creatorBadge(link.created_by)),
      ),
    );

    const toggle = button('Link stats', {
      variant: 'ghost',
      size: 'sm',
      icon: 'chevron-down',
      iconOnly: true,
      title: `Click stats and creator for ${link.slug}`,
      className: 'link-toggle',
      onClick: () => {
        const expand = meta.hidden;
        meta.hidden = !expand;
        toggle.setAttribute('aria-expanded', String(expand));
        if (expand) expandedMeta.add(link.slug);
        else expandedMeta.delete(link.slug);
      },
    });
    toggle.setAttribute('aria-expanded', String(isExpanded));
    toggle.setAttribute('aria-controls', metaId);

    card.append(
      el(
        'div',
        { class: 'link-top' },
        el(
          'div',
          { class: 'link-id' },
          el('h2', { class: 'link-slug mono', title: link.slug }, link.slug),
          el(
            'p',
            { class: 'link-url mono', title: shortUrl(link.slug) },
            shortUrl(link.slug),
          ),
        ),
        el('div', { class: 'link-top-end' }, badgeNode(link), toggle),
      ),
      el(
        'div',
        { class: 'link-target' },
        el('span', { class: 'target-label' }, 'Goes to'),
        targetNode(link.target, 'target-url mono'),
      ),
      meta,
      el('div', { class: 'link-actions' }, copyButton(link), menuButton(link)),
    );
    return card;
  }

  function renderListError(message: string): void {
    closeOpenMenu();
    list.classList.remove('is-cards', 'is-table');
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

  // --- Context menu (desktop anchored menu, mobile bottom sheet) ----------
  function toggleMenu(anchor: HTMLElement, link: Link): void {
    if (openMenu) {
      openMenu.close();
      return;
    }
    let handle: PopoverHandle | null = null;

    const item = (
      label: string,
      iconName: IconName,
      action: () => void,
      opts: { danger?: boolean } = {},
    ): HTMLButtonElement =>
      el(
        'button',
        {
          type: 'button',
          class: `menu-item${opts.danger ? ' menu-item-danger' : ''}`,
          role: 'menuitem',
          onclick: () => {
            handle?.close();
            action();
          },
        },
        icon(iconName),
        el('span', {}, label),
      );

    const panel = el(
      'div',
      {
        class: 'popover menu',
        role: 'menu',
        'aria-label': `Actions for ${shortUrl(link.slug)}`,
      },
      el(
        'div',
        { class: 'menu-head' },
        el('span', { class: 'menu-head-title' }, 'Link actions'),
        el(
          'span',
          { class: 'menu-head-url mono', title: shortUrl(link.slug) },
          shortUrl(link.slug),
        ),
      ),
      item('Copy short link', 'copy', () => void copyLink(link)),
      item('QR code', 'qr', () => void openQr(link)),
      item('Edit destination', 'edit', () => openEdit(link)),
      el('div', { class: 'menu-sep', role: 'separator' }),
      link.disabled
        ? item('Enable link', 'refresh', () => void setDisabled(link, false))
        : item('Disable link', 'ban', () => void setDisabled(link, true), { danger: true }),
    );

    handle = openPopover({
      trigger: anchor,
      panel,
      scrim: true,
      focus: 'first',
      place: (p, t) => positionFloating(p, t, { align: 'right', gap: 6, mobileSheet: true }),
      onClose: () => {
        if (openMenu === handle) openMenu = null;
        handle = null;
      },
    });
    openMenu = handle;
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

  // --- Edit dialog --------------------------------------------------------
  let editDialog: HTMLDialogElement | null = null;

  function openEdit(link: Link): void {
    editDialog?.remove();
    const input = el('input', {
      id: 'edit-target',
      class: 'input',
      type: 'url',
      inputmode: 'url',
      value: link.target,
      placeholder: 'https://…',
      autocomplete: 'off',
      spellcheck: 'false',
      maxlength: '2048',
    });
    const error = el('p', { class: 'form-error', role: 'alert', hidden: true });
    const save = button('Save changes', { variant: 'primary', type: 'submit' });
    const cancel = button('Cancel', { variant: 'ghost' });
    let busy = false;

    const dialog: HTMLDialogElement = el(
      'dialog',
      { class: 'dialog sheet-dialog', 'aria-labelledby': 'edit-title' },
      el(
        'form',
        { class: 'dialog-card edit-form', novalidate: true },
        el('div', { class: 'sheet-handle', 'aria-hidden': 'true' }),
        el(
          'div',
          { class: 'dialog-head' },
          el(
            'div',
            { class: 'dialog-heading' },
            el('h2', { class: 'dialog-title', id: 'edit-title' }, 'Edit destination'),
            el(
              'p',
              { class: 'dialog-text mono edit-slug', title: shortUrl(link.slug) },
              shortUrl(link.slug),
            ),
          ),
          button('Close', {
            variant: 'ghost',
            size: 'sm',
            icon: 'x',
            iconOnly: true,
            title: 'Close',
            onClick: () => dialog.close(),
          }),
        ),
        el(
          'div',
          { class: 'field' },
          el('label', { for: 'edit-target' }, 'Destination URL'),
          input,
          el('p', { class: 'field-help' }, 'Start with http:// or https://.'),
        ),
        error,
        el('div', { class: 'form-actions' }, cancel, save),
      ),
    );

    const form = dialog.querySelector('form')!;
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog && !busy) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (editDialog === dialog) editDialog = null;
      dialog.remove();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      error.hidden = true;
      input.removeAttribute('aria-invalid');
      const value = input.value.trim();
      if (value === '') {
        error.textContent = 'Enter a destination URL.';
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      busy = true;
      save.disabled = true;
      cancel.disabled = true;
      input.disabled = true;
      setButtonBusy(save, true, 'Saving…');
      try {
        const updated = await api.updateLink(link.slug, { target: value });
        replaceLink(updated);
        toast('Destination updated');
        dialog.close();
      } catch (err) {
        busy = false;
        save.disabled = false;
        cancel.disabled = false;
        input.disabled = false;
        setButtonBusy(save, false, 'Save changes');
        error.textContent = friendlyError(err);
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
    });

    editDialog = dialog;
    document.body.append(dialog);
    dialog.showModal();
    if (!isSheetViewport()) {
      input.focus();
      input.select();
    }
  }

  // --- QR dialog ----------------------------------------------------------
  async function openQr(link: Link): Promise<void> {
    const qrImage = el('img', {
      class: 'qr-image',
      alt: `QR code for ${shortUrl(link.slug)}`,
      width: '260',
      height: '260',
    });
    const qrWrap = el(
      'div',
      { class: 'qr-wrap' },
      el('p', { class: 'state-msg' }, 'Generating QR code…'),
    );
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

  // --- Responsive table / cards switch ------------------------------------
  const desktopQuery = window.matchMedia(TABLE_QUERY);
  const onDesktopChange = (): void => {
    if (!list.isConnected) {
      desktopQuery.removeEventListener('change', onDesktopChange);
      return;
    }
    closeOpenMenu();
    if (links.length > 0) renderList();
    else if (list.getAttribute('aria-busy') === 'true') renderLinkSkeleton();
  };
  desktopQuery.addEventListener('change', onDesktopChange);

  updatePreview();
  void load();

  return { openCreate };
}
