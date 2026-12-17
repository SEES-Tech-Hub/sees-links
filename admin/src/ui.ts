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

export function avatar(email: string): HTMLElement {
  const initial = (email.trim()[0] ?? '?').toUpperCase();
  return el('span', { class: 'avatar', 'aria-hidden': 'true' }, initial);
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
