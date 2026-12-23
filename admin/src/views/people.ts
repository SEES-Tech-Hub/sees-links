import { api } from '../api';
import { ApiError, errorMessage } from '../errors';
import { formatCount, formatDate, pluralize } from '../format';
import type { Me, NewPerson, Person } from '../types';
import {
  avatar,
  button,
  confirmAction,
  copyText,
  el,
  setButtonBusy,
  skeletonLine,
  toast,
} from '../ui';

export interface PeopleController {
  reload(): void;
}

const PAGE_SIZE = 50;

const FALLBACK_MESSAGES: Record<string, string> = {
  invalid_email: "Enter a valid email address (254 characters max).",
  already_has_access: 'That email already has access.',
  forbidden: 'Only the owner can change access.',
  cannot_remove_owner: "The owner can't be removed.",
  not_found: 'That person no longer has access.',
};

/** Shows a new person's login details, the only time their password is visible. */
function showPassword(person: NewPerson): void {
  const details = `SEES Links login\nhttps://go.seesunilag.com\nEmail: ${person.email}\nPassword: ${person.password}`;
  const copy = button('Copy login details', {
    variant: 'primary',
    icon: 'copy',
    onClick: async () => {
      if (await copyText(details)) toast('Copied. Send it to them privately.');
      else toast("Couldn't copy. Select the password and copy it.", 'error');
    },
  });
  const dialog = el(
    'dialog',
    { class: 'dialog' },
    el(
      'div',
      { class: 'dialog-card' },
      el('h2', { class: 'dialog-title' }, `Added ${person.email}`),
      el(
        'p',
        { class: 'dialog-text' },
        "Send them this password. You won't see it again. If it gets lost, remove them and add them again.",
      ),
      el('input', {
        class: 'input mono',
        value: person.password,
        readonly: true,
        'aria-label': 'Password',
        onfocus: (event: Event) => (event.target as HTMLInputElement).select(),
      }),
      el(
        'div',
        { class: 'dialog-actions' },
        button('Done', { onClick: () => dialog.close() }),
        copy,
      ),
    ),
  );
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  copy.focus();
}

function friendlyError(error: unknown): string {
  if (error instanceof ApiError) {
    return FALLBACK_MESSAGES[error.code] ?? error.message;
  }
  return errorMessage(error);
}

export function mountPeople(container: HTMLElement, me: Me): PeopleController {
  const isOwner = me.role === 'owner';
  let people: Person[] = [];
  let visibleCount = PAGE_SIZE;
  let loadToken = 0;

  const sub = el('p', { class: 'view-sub' }, 'Loading people…');
  const alert = el('p', { class: 'form-error alert', role: 'alert', hidden: true });
  const list = el('div', { class: 'people-list' });

  const head = el(
    'header',
    { class: 'view-head' },
    el(
      'div',
      { class: 'view-heading' },
      el('h1', { class: 'view-title' }, 'People'),
      sub,
    ),
  );

  // --- Add person (owner only) -------------------------------------------
  const emailInput = el('input', {
    id: 'add-email',
    class: 'input',
    type: 'email',
    inputmode: 'email',
    placeholder: 'name@seesunilag.com',
    autocomplete: 'off',
    spellcheck: 'false',
    maxlength: '254',
  });
  const addSubmit = button('Add person', { variant: 'primary', type: 'submit', icon: 'plus' });
  const addError = el('p', { class: 'form-error', role: 'alert', hidden: true });
  const addForm = el(
    'form',
    { class: 'card add-card', novalidate: true },
    el(
      'div',
      { class: 'add-row' },
      el(
        'div',
        { class: 'field add-field' },
        el('label', { for: 'add-email' }, 'Add someone by email'),
        emailInput,
      ),
      el('div', { class: 'add-action' }, addSubmit),
    ),
    addError,
    el(
      'p',
      { class: 'field-help' },
      "You'll get a password to send them. They can manage links, but not people.",
    ),
  );

  function showAddError(message: string): void {
    addError.textContent = message;
    addError.hidden = false;
  }
  function hideAddError(): void {
    addError.textContent = '';
    addError.hidden = true;
  }
  function showAlert(message: string): void {
    alert.textContent = message;
    alert.hidden = false;
  }
  function hideAlert(): void {
    alert.textContent = '';
    alert.hidden = true;
  }

  if (isOwner) {
    addForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      hideAddError();
      hideAlert();
      emailInput.removeAttribute('aria-invalid');
      const email = emailInput.value.trim();
      if (email === '') {
        showAddError('Enter an email address.');
        emailInput.setAttribute('aria-invalid', 'true');
        emailInput.focus();
        return;
      }
      setButtonBusy(addSubmit, true, 'Adding…');
      emailInput.disabled = true;
      try {
        const person = await api.addPerson(email);
        addForm.reset();
        showPassword(person);
        await load();
      } catch (error) {
        showAddError(friendlyError(error));
        emailInput.setAttribute('aria-invalid', 'true');
        emailInput.focus();
      } finally {
        setButtonBusy(addSubmit, false, 'Add person');
        emailInput.disabled = false;
      }
    });
  }

  container.append(
    head,
    isOwner
      ? addForm
      : el(
          'p',
          { class: 'note' },
          'Only the owner can add or remove people. You can see who has access.',
        ),
    alert,
    list,
  );

  async function load(): Promise<void> {
    const token = ++loadToken;
    if (people.length === 0) {
      renderPeopleSkeleton();
    } else {
      list.classList.add('is-loading');
    }
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api.listPeople();
      if (token !== loadToken) return;
      people = data;
      visibleCount = PAGE_SIZE;
      renderList();
      updateSub();
    } catch (error) {
      if (token !== loadToken) return;
      list.classList.remove('is-grouped');
      list.replaceChildren(
        el(
          'div',
          { class: 'card state-card' },
          el('h2', { class: 'state-title' }, "Couldn't load people"),
          el('p', { class: 'state-text' }, friendlyError(error)),
          button('Try again', { variant: 'primary', onClick: () => void load() }),
        ),
      );
      sub.textContent = 'Could not load people';
    } finally {
      if (token === loadToken) {
        list.classList.remove('is-loading');
        list.removeAttribute('aria-busy');
      }
    }
  }

  function renderPersonSkeleton(isAdmin: boolean): HTMLElement {
    const meta = isAdmin
      ? el(
          'p',
          { class: 'person-meta sk-person-meta-wrap' },
          el('span', { class: 'skeleton sk-person-meta-seg sk-person-meta-seg-1' }),
          el('span', { class: 'skeleton sk-person-meta-seg sk-person-meta-seg-2' }),
          el('span', { class: 'skeleton sk-person-meta-seg sk-person-meta-seg-3' }),
        )
      : skeletonLine('sk-line-person-meta', 'sk-person-meta');
    return el(
      'article',
      { class: 'card person-card person-skeleton', 'aria-hidden': 'true' },
      el('span', { class: 'avatar skeleton' }),
      el(
        'div',
        { class: 'person-info' },
        skeletonLine('sk-line-person-email', 'sk-person-email'),
        meta,
      ),
      el('span', { class: 'badge skeleton sk-person-badge' }),
      isAdmin && isOwner
        ? el('span', { class: 'btn btn-sm skeleton sk-person-remove' })
        : null,
    );
  }

  function renderPeopleSkeleton(): void {
    const status = el(
      'span',
      { class: 'sr-only', role: 'status', 'aria-live': 'polite' },
      'Loading people…',
    );
    list.classList.add('is-grouped');
    list.replaceChildren(
      status,
      renderPersonSkeleton(false),
      renderPersonSkeleton(true),
    );
  }

  function updateSub(): void {
    sub.textContent = `${pluralize(people.length, 'person', 'people')} with access`;
  }

  function renderList(): void {
    list.replaceChildren();
    // The owner is always pinned first (PRD P1).
    const sorted = [...people].sort((a, b) => {
      if (a.role === b.role) return 0;
      return a.role === 'owner' ? -1 : 1;
    });
    list.classList.toggle('is-grouped', sorted.length > 0);
    for (const person of sorted.slice(0, visibleCount)) {
      list.append(renderPerson(person));
    }
    const more = renderMore(sorted.length);
    if (more) list.append(more);
  }

  function renderMore(total: number): HTMLElement | null {
    if (total <= PAGE_SIZE) return null;
    const shown = Math.min(visibleCount, total);
    const allShown = shown >= total;
    const step = Math.min(PAGE_SIZE, total - shown);
    const footer = el(
      'div',
      { class: 'list-more' },
      el(
        'p',
        { class: 'list-more-text', role: 'status', tabindex: '-1' },
        allShown
          ? `All ${formatCount(total)} people shown`
          : `Showing ${formatCount(shown)} of ${formatCount(total)} people`,
      ),
    );
    if (!allShown) {
      footer.append(
        button(`Load ${formatCount(step)} more`, {
          variant: 'ghost',
          onClick: () => {
            visibleCount = Math.min(total, visibleCount + PAGE_SIZE);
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

  function renderPerson(person: Person): HTMLElement {
    const isPersonOwner = person.role === 'owner';
    const meta = isPersonOwner
      ? 'Owner · set at deploy'
      : `Added by ${person.added_by ?? '—'} · ${formatDate(person.added_at)}`;
    const row = el(
      'article',
      { class: `card person-card${isPersonOwner ? ' is-owner' : ''}` },
      avatar(person.email),
      el(
        'div',
        { class: 'person-info' },
        el('p', { class: 'person-email' }, person.email),
        el('p', { class: 'person-meta', title: person.added_by ?? undefined }, meta),
      ),
      el(
        'span',
        { class: `badge ${isPersonOwner ? 'badge-owner' : 'badge-admin'}` },
        isPersonOwner ? 'Owner' : 'Admin',
      ),
      isOwner && !isPersonOwner
        ? button('Remove', {
            size: 'sm',
            variant: 'danger-ghost',
            icon: 'trash',
            onClick: () => void removePerson(person),
          })
        : null,
    );
    return row;
  }

  async function removePerson(person: Person): Promise<void> {
    const ok = await confirmAction({
      title: `Remove ${person.email}?`,
      message:
        "They'll be logged out and their password will stop working.",
      confirmLabel: 'Remove access',
      tone: 'danger',
    });
    if (!ok) return;
    hideAlert();
    try {
      await api.removePerson(person.email);
      toast(`Removed ${person.email}`);
      await load();
    } catch (error) {
      showAlert(friendlyError(error));
    }
  }

  void load();

  return { reload: () => void load() };
}
