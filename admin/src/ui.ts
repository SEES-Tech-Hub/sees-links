import { ICONS, type IconName } from './icons';

type Child = Node | string | number | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') {
      node.className = String(value);
    } else if (key === 'value') {
      (node as unknown as HTMLInputElement).value = String(value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function icon(name: IconName, weight: 'outline' | 'solid' = 'outline'): SVGSVGElement {
  const def = ICONS[name];
  const markup = weight === 'solid' && def.solid ? def.solid : def.outline;
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  const svg = template.content.firstElementChild as SVGSVGElement;
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

/** A button with an optional icon. Always type="button" unless told otherwise. */
export function button(
  label: string,
  opts: {
    icon?: IconName;
    variant?: 'primary' | 'ghost' | 'danger' | 'danger-ghost' | 'subtle';
    size?: 'sm' | 'md';
    type?: 'button' | 'submit';
    className?: string;
    onClick?: (event: MouseEvent) => void;
    iconOnly?: boolean;
    title?: string;
  } = {},
): HTMLButtonElement {
  const variant = opts.variant ?? 'ghost';
  const cls = [
    'btn',
    `btn-${variant}`,
    opts.size === 'sm' ? 'btn-sm' : '',
    opts.iconOnly ? 'btn-icon' : '',
    opts.className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const node = el(
    'button',
    {
      type: opts.type ?? 'button',
      class: cls,
      title: opts.title,
      'aria-label': opts.iconOnly ? (opts.title ?? label) : undefined,
      'data-label': opts.iconOnly ? undefined : label,
      onclick: opts.onClick,
    },
    opts.icon ? icon(opts.icon) : null,
    opts.iconOnly ? null : el('span', { class: 'btn-label' }, label),
  );
  return node;
}

export function setButtonBusy(btn: HTMLButtonElement, busy: boolean, busyLabel: string): void {
  btn.disabled = busy;
  const label = btn.querySelector('.btn-label');
  if (!label) return;
  if (busy) {
    label.textContent = busyLabel;
  } else {
    label.textContent = btn.dataset.label ?? label.textContent ?? '';
  }
}

export function avatar(email: string, extraClass = ''): HTMLElement {
  const initial = (email.trim()[0] ?? '?').toUpperCase();
  return el(
    'span',
    { class: `avatar${extraClass ? ` ${extraClass}` : ''}`, 'aria-hidden': 'true' },
    initial,
  );
}

let seesMarkSeq = 0;

/** Animated SEES ball mark, shared by the boot screen and loading states. */
export function seesMark(): SVGSVGElement {
  const maskId = `sees-mark-mask-${++seesMarkSeq}`;
  const traces: ReadonlyArray<readonly [string, number, number]> = [
    ['M50 33 V14', 50, 10],
    ['M43 35 V26 L35 18', 32.5, 15.5],
    ['M57 35 V26 L65 18', 67.5, 15.5],
  ];
  const traceMarkup = traces
    .map(
      ([d, cx, cy]) =>
        `<g><path d="${d}" pathLength="1" class="sees-trace"></path><circle cx="${cx}" cy="${cy}" r="3.2"></circle></g>`,
    )
    .join('');
  const rotated = [0, 90, 180, 270]
    .map((angle) => `<g transform="rotate(${angle} 50 50)">${traceMarkup}</g>`)
    .join('');
  const template = document.createElement('template');
  template.innerHTML = `<svg class="sees-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <mask id="${maskId}">
        <rect width="100" height="100" fill="white"></rect>
        <circle cx="50" cy="50" r="10" stroke="black" stroke-width="3"></circle>
      </mask>
    </defs>
    <g class="sees-traces-animate" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${rotated}</g>
    <circle cx="50" cy="50" r="18" fill="currentColor" mask="url(#${maskId})"></circle>
    <circle cx="50" cy="50" r="5.5" fill="currentColor" class="sees-ball"></circle>
  </svg>`;
  return template.content.firstElementChild as SVGSVGElement;
}

export function seesLoader(label: string): HTMLDivElement {
  return el(
    'div',
    { class: 'sees-loader', role: 'status', 'aria-live': 'polite' },
    seesMark(),
    el('span', { class: 'sees-loader-label' }, label),
  );
}

let toastHost: HTMLElement | null = null;

export function toast(message: string, tone: 'default' | 'error' = 'default'): void {
  if (!toastHost) {
    toastHost = el('div', { class: 'toasts', 'aria-live': 'polite', 'aria-atomic': 'false' });
    document.body.append(toastHost);
  }
  const node = el(
    'div',
    { class: `toast toast-${tone}` },
    icon(tone === 'error' ? 'x' : 'check'),
    el('span', {}, message),
  );
  toastHost.append(node);
  requestAnimationFrame(() => node.classList.add('is-in'));
  window.setTimeout(() => {
    node.classList.remove('is-in');
    window.setTimeout(() => node.remove(), 250);
  }, 2800);
}

export interface PopoverHandle {
  readonly panel: HTMLElement;
  close(opts?: { restoreFocus?: boolean }): void;
}

interface ActivePopover {
  close(opts?: { restoreFocus?: boolean }): void;
}

let activePopover: ActivePopover | null = null;

/** Close whichever popover/menu is open (used on route changes). */
export function closePopover(): void {
  activePopover?.close({ restoreFocus: false });
}

function focusableIn(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>(
    'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
  );
}

/**
 * One dismissable popover at a time, appended to <body> (so it never clips
 * inside cards, tables or scroll containers). Closes on outside pointerdown,
 * Escape, resize, scroll, or another popover opening.
 */
export function openPopover(opts: {
  trigger: HTMLElement;
  panel: HTMLElement;
  scrim?: boolean;
  focus?: 'first' | 'panel' | 'none';
  place?: (panel: HTMLElement, trigger: HTMLElement) => void;
  onClose?: () => void;
}): PopoverHandle {
  activePopover?.close({ restoreFocus: false });

  const { trigger, panel } = opts;
  const isMenu = panel.getAttribute('role') === 'menu';
  const previousExpanded = trigger.getAttribute('aria-expanded');
  trigger.setAttribute('aria-expanded', 'true');

  let scrimEl: HTMLElement | null = null;
  if (opts.scrim) {
    scrimEl = el('div', { class: 'popover-scrim', 'aria-hidden': 'true' });
    document.body.append(scrimEl);
  }
  document.body.append(panel);
  opts.place?.(panel, trigger);

  let closed = false;
  const handle: PopoverHandle = {
    panel,
    close: (closeOpts) => close(closeOpts),
  };

  function close(closeOpts: { restoreFocus?: boolean } = {}): void {
    if (closed) return;
    closed = true;
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll, true);
    panel.remove();
    scrimEl?.remove();
    if (previousExpanded === null) trigger.removeAttribute('aria-expanded');
    else trigger.setAttribute('aria-expanded', previousExpanded);
    if (activePopover === handle) activePopover = null;
    opts.onClose?.();
    if (closeOpts.restoreFocus !== false && trigger.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  }

  function onPointerDown(event: PointerEvent): void {
    const target = event.target as Node | null;
    if (!target) return;
    if (panel.contains(target) || trigger.contains(target)) return;
    close({ restoreFocus: false });
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
      return;
    }
    if (!isMenu) return;
    const items = [...panel.querySelectorAll<HTMLElement>('.menu-item:not(:disabled)')];
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length;
    else if (event.key === 'ArrowUp')
      next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next >= 0) {
      event.preventDefault();
      items[next].focus({ preventScroll: true });
    }
  }

  function onResize(): void {
    close({ restoreFocus: false });
  }

  function onScroll(event: Event): void {
    const target = event.target as Node | null;
    if (target && panel.contains(target)) return;
    close({ restoreFocus: false });
  }

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', onScroll, true);

  activePopover = handle;

  if (opts.focus !== 'none') {
    const first = opts.focus === 'panel' ? null : focusableIn(panel);
    if (first) {
      first.focus({ preventScroll: true });
    } else {
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    }
  }

  return handle;
}

/** Fixed-position popover placement, clamped to the viewport. */
export function positionFloating(
  panel: HTMLElement,
  trigger: HTMLElement,
  opts: { align?: 'left' | 'right' | 'center'; gap?: number; mobileSheet?: boolean } = {},
): void {
  if (opts.mobileSheet && window.matchMedia('(max-width: 900px)').matches) {
    panel.style.left = '';
    panel.style.top = '';
    return;
  }
  const gap = opts.gap ?? 8;
  const margin = 12;
  const rect = trigger.getBoundingClientRect();
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  let left: number;
  if (opts.align === 'right') left = rect.right - width;
  else if (opts.align === 'center') left = rect.left + rect.width / 2 - width / 2;
  else left = rect.left;
  left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
  let top = rect.bottom + gap;
  if (top + height > window.innerHeight - margin && rect.top - gap - height >= margin) {
    top = rect.top - gap - height;
  }
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

/** Avatar-only creator control; click/tap reveals the full email. */
export function creatorBadge(email: string): HTMLButtonElement {
  let handle: PopoverHandle | null = null;
  const badge = el(
    'button',
    {
      type: 'button',
      class: 'creator-badge',
      title: email,
      'aria-label': `Created by ${email}`,
      'aria-haspopup': 'true',
      'aria-expanded': 'false',
    },
    avatar(email, 'avatar-sm'),
  );
  badge.addEventListener('click', () => {
    if (handle) {
      handle.close();
      return;
    }
    const panel = el(
      'div',
      { class: 'popover creator-pop', role: 'tooltip' },
      avatar(email, 'avatar-sm'),
      el('span', { class: 'creator-pop-email' }, email),
    );
    handle = openPopover({
      trigger: badge,
      panel,
      focus: 'none',
      place: (p, t) => positionFloating(p, t, { align: 'center', gap: 8 }),
      onClose: () => {
        handle = null;
      },
    });
  });
  return badge;
}

export function confirmAction(opts: {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
}): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
      if (dialog.open) dialog.close();
    };

    const cancel = button('Cancel', {
      variant: 'ghost',
      onClick: () => finish(false),
    });
    const confirm = button(opts.confirmLabel, {
      variant: opts.tone === 'danger' ? 'danger' : 'primary',
      onClick: () => finish(true),
    });

    const dialog = el(
      'dialog',
      { class: 'dialog' },
      el(
        'div',
        { class: 'dialog-card' },
        el('h2', { class: 'dialog-title' }, opts.title),
        el('p', { class: 'dialog-text' }, opts.message),
        el('div', { class: 'dialog-actions' }, cancel, confirm),
      ),
    );
    dialog.addEventListener('close', () => {
      finish(false);
      dialog.remove();
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) finish(false);
    });
    document.body.append(dialog);
    dialog.showModal();
    (opts.tone === 'danger' ? cancel : confirm).focus();
  });
}
