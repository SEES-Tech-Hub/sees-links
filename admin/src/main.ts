import { api, usingMock } from './api';
import { ApiError, errorMessage } from './errors';
import type { IconName } from './icons';
import { setMockRole } from './mock';
import type { Me, Role } from './types';
import {
  avatar,
  button,
  closePopover,
  el,
  icon,
  openPopover,
  positionFloating,
  type PopoverHandle,
} from './ui';
import { mountLinks, type LinksController } from './views/links';
import { mountPeople } from './views/people';

type Route = 'links' | 'people';

const app = document.getElementById('app')!;
const COLLAPSE_KEY = 'sees:rail-collapsed';
const SIGN_OUT_URL = '/cdn-cgi/access/logout';

let me: Me | null = null;
let route: Route = 'links';
let linksController: LinksController | null = null;
let routeNavigator: (() => void) | null = null;

function roleLabel(role: Role): string {
  return role === 'owner' ? 'Owner' : 'Admin';
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean): void {
  try {
    localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0');
  } catch {
    /* private mode — collapse just won't persist */
  }
}

async function boot(): Promise<void> {
  try {
    me = await api.me();
  } catch (error) {
    renderBootError(error);
    return;
  }
  renderShell();
  routeNavigator?.();
}

function renderBootError(error: unknown): void {
  app.removeAttribute('aria-busy');
  app.className = 'boot-screen';
  const denied = error instanceof ApiError && error.status === 403;
  const title = denied ? "You don't have access" : "Couldn't load SEES Links";
  const text = denied
    ? 'Ask the owner to add your email on the People screen, then try again.'
    : errorMessage(error);
  const children: Node[] = [
    el('img', { class: 'boot-card-logo', src: './sees-logo-green.png', alt: '', width: '72', height: '72' }),
    el('h1', { class: 'boot-card-title' }, title),
    el('p', { class: 'boot-card-text' }, text),
  ];
  if (!denied) {
    children.push(button('Try again', { variant: 'primary', onClick: () => window.location.reload() }));
  }
  app.replaceChildren(el('div', { class: 'boot-card' }, ...children));
}

interface NavRef {
  target: Route;
  root: HTMLAnchorElement;
  iconWrap: HTMLElement;
  iconName: IconName;
}

function renderShell(): void {
  if (!me) return;
  const currentMe = me;
  let collapsed = readCollapsed();
  const navRefs: NavRef[] = [];

  app.className = 'app';
  app.removeAttribute('aria-busy');
  app.replaceChildren();

  // --- Sidebar (desktop) --------------------------------------------------
  const railNavItem = (target: Route, label: string, iconName: IconName): HTMLAnchorElement => {
    const iconWrap = el('span', { class: 'nav-icon' }, icon(iconName));
    const link = el(
      'a',
      { class: 'nav-item', href: `#${target}`, title: label, 'data-nav': target },
      iconWrap,
      el('span', { class: 'nav-label' }, label),
    );
    navRefs.push({ target, root: link, iconWrap, iconName });
    return link;
  };

  const railNav = el(
    'nav',
    { class: 'rail-nav', 'aria-label': 'Primary' },
    railNavItem('links', 'Links', 'link'),
    railNavItem('people', 'People', 'people'),
  );

  const collapseBtn = el(
    'button',
    {
      class: 'rail-collapse',
      type: 'button',
      title: 'Collapse sidebar',
      'aria-label': 'Collapse sidebar',
      'aria-expanded': 'true',
      onclick: () => toggleCollapse(),
    },
    el('span', { class: 'nav-icon' }, icon('sidebar-left')),
    el('span', { class: 'nav-label' }, 'Collapse sidebar'),
  );

  const devSwitch = usingMock
    ? el(
        'button',
        {
          class: 'dev-switch',
          type: 'button',
          title: 'Mock data only: switch between owner and admin view',
          onclick: () => void switchMockRole(),
        },
        el('span', { class: 'dev-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'dev-text' }, `Mock data · view as ${currentMe.role === 'owner' ? 'admin' : 'owner'}`),
      )
    : null;

  const railMe = el(
    'div',
    { class: 'rail-me' },
    avatar(currentMe.email),
    el(
      'span',
      { class: 'rail-me-text' },
      el('span', { class: 'rail-me-email', title: currentMe.email }, currentMe.email),
      el('span', { class: 'rail-me-role' }, roleLabel(currentMe.role)),
    ),
  );

  const railSignOut = el(
    'a',
    { class: 'rail-signout', href: SIGN_OUT_URL, title: 'Sign out' },
    el('span', { class: 'nav-icon' }, icon('logout')),
    el('span', { class: 'nav-label' }, 'Sign out'),
  );

  const rail = el(
    'aside',
    { class: 'rail-wrap' },
    el(
      'div',
      { class: 'rail' },
      el(
        'a',
        { class: 'brand', href: '#links', 'aria-label': 'SEES Links home' },
        el('img', {
          class: 'brand-logo',
          src: './sees-logo-white.png',
          alt: '',
          width: '48',
          height: '48',
        }),
        el(
          'span',
          { class: 'brand-text' },
          el('span', { class: 'brand-name' }, 'SEES Links'),
          el('span', { class: 'brand-sub mono' }, 'go.seesunilag.com'),
        ),
      ),
      railNav,
      el('div', { class: 'rail-spacer' }),
      devSwitch,
      railMe,
      railSignOut,
      collapseBtn,
    ),
  );

  // --- Top bar (mobile) ---------------------------------------------------
  const accountBtn = el(
    'button',
    {
      class: 'account-trigger',
      type: 'button',
      title: 'Account',
      'aria-label': `Account: ${currentMe.email}`,
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
    },
    avatar(currentMe.email),
  );

  let accountHandle: PopoverHandle | null = null;
  accountBtn.addEventListener('click', () => {
    if (accountHandle) {
      accountHandle.close();
      return;
    }
    const nextRole: Role = currentMe.role === 'owner' ? 'admin' : 'owner';
    const panel = el(
      'div',
      { class: 'popover account-panel', role: 'dialog', 'aria-label': 'Account' },
      el(
        'div',
        { class: 'account-head' },
        avatar(currentMe.email),
        el(
          'div',
          { class: 'account-id' },
          el('span', { class: 'account-email' }, currentMe.email),
          el(
            'span',
            { class: `badge ${currentMe.role === 'owner' ? 'badge-owner' : 'badge-admin'}` },
            roleLabel(currentMe.role),
          ),
        ),
      ),
      usingMock
        ? el(
            'button',
            {
              class: 'account-switch',
              type: 'button',
              onClick: () => {
                accountHandle?.close();
                void switchMockRole();
              },
            },
            icon('refresh'),
            el('span', {}, `Mock data · view as ${nextRole}`),
          )
        : null,
      el(
        'a',
        { class: 'account-signout', href: SIGN_OUT_URL },
        icon('logout'),
        el('span', {}, 'Sign out'),
      ),
    );
    accountHandle = openPopover({
      trigger: accountBtn,
      panel,
      focus: 'first',
      place: (p, t) => positionFloating(p, t, { align: 'right', gap: 16 }),
      onClose: () => {
        accountHandle = null;
      },
    });
  });

  const topbar = el(
    'header',
    { class: 'topbar' },
    el(
      'a',
      { class: 'brand brand-mobile', href: '#links', 'aria-label': 'SEES Links home' },
      el('img', {
        class: 'brand-logo',
        src: './sees-logo-green.png',
        alt: '',
        width: '40',
        height: '40',
      }),
      el('span', { class: 'brand-name' }, 'SEES Links'),
    ),
    accountBtn,
  );

  // --- Bottom dock (mobile) ----------------------------------------------
  const dockItem = (target: Route, label: string, iconName: IconName): HTMLAnchorElement => {
    const iconWrap = el('span', { class: 'nav-icon' }, icon(iconName));
    const link = el(
      'a',
      { class: 'dock-item', href: `#${target}`, 'data-nav': target },
      iconWrap,
      el('span', { class: 'dock-label' }, label),
    );
    navRefs.push({ target, root: link, iconWrap, iconName });
    return link;
  };

  const newDockBtn = el(
    'button',
    {
      class: 'dock-new',
      type: 'button',
      'aria-label': 'New link',
      title: 'New link',
      onclick: () => openNewFromDock(),
    },
    icon('plus'),
  );

  // Pill halves joined by an SVG notch: 34px bowl concentric with the 56px
  // gold button, plus concave shoulder fillets where the bowl meets the edge.
  const dockBg = el('span', { class: 'dock-bg', 'aria-hidden': 'true' });
  dockBg.innerHTML = `
    <span class="dock-bg-side is-left"></span>
    <svg class="dock-bg-notch" viewBox="0 0 104 64" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path class="dock-bg-fill" d="M-1 0.5 H6 C13 0.5 18 3 18 8 A34 34 0 0 0 86 8 C86 3 91 0.5 98 0.5 H105 V64 H-1 Z"></path>
      <path class="dock-bg-edge" d="M-1 0.5 H6 C13 0.5 18 3 18 8 A34 34 0 0 0 86 8 C86 3 91 0.5 98 0.5 H105" stroke-width="1"></path>
      <path class="dock-bg-edge" d="M-1 63.5 H105" stroke-width="1"></path>
    </svg>
    <span class="dock-bg-side is-right"></span>
  `;

  const dock = el(
    'nav',
    { class: 'dock', 'aria-label': 'Primary' },
    dockBg,
    dockItem('links', 'Links', 'link'),
    el('span', { class: 'dock-slot' }, newDockBtn),
    dockItem('people', 'People', 'people'),
  );

  const view = el('main', { class: 'main', id: 'view', tabindex: '-1' });
  const content = el('div', { class: 'content' }, topbar, view);

  app.append(rail, content, dock);

  updateNavRefs();
  applyCollapsed(collapsed);

  // --- Shell helpers ------------------------------------------------------
  function updateNavRefs(): void {
    for (const ref of navRefs) {
      const active = ref.target === route;
      if (active) ref.root.setAttribute('aria-current', 'page');
      else ref.root.removeAttribute('aria-current');
      ref.iconWrap.replaceChildren(icon(ref.iconName, active ? 'solid' : 'outline'));
    }
  }

  function applyCollapsed(next: boolean): void {
    collapsed = next;
    app.classList.toggle('is-collapsed', collapsed);
    const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute('aria-label', label);
    collapseBtn.title = label;
  }

  function toggleCollapse(): void {
    const next = !collapsed;
    writeCollapsed(next);
    applyCollapsed(next);
  }

  function openNewFromDock(): void {
    if (route !== 'links') {
      history.pushState(null, '', '#links');
      route = 'links';
      renderRoute();
    }
    linksController?.openCreate();
  }

  function renderRoute(): void {
    closePopover();
    route = location.hash === '#people' ? 'people' : 'links';
    updateNavRefs();
    view.replaceChildren();
    linksController = null;
    if (route === 'people') {
      mountPeople(view, currentMe);
      document.title = 'People · SEES Links';
    } else {
      linksController = mountLinks(view);
      document.title = 'Links · SEES Links';
    }
    window.scrollTo(0, 0);
  }

  async function switchMockRole(): Promise<void> {
    closePopover();
    const next: Role = currentMe.role === 'owner' ? 'admin' : 'owner';
    setMockRole(next);
    me = await api.me();
    renderShell();
    routeNavigator?.();
  }

  // The global hashchange listener calls this navigator, so re-rendering the
  // shell never leaves a stale listener behind.
  routeNavigator = renderRoute;
}

function installSheetViewportSync(): void {
  const root = document.documentElement;
  const vv = window.visualViewport;
  if (!vv) return;
  let frame = 0;

  const sync = (): void => {
    frame = 0;
    const height = Math.round(vv.height * 100) / 100;
    const inset = Math.max(
      0,
      Math.round((window.innerHeight - vv.offsetTop - vv.height) * 100) / 100,
    );
    root.style.setProperty('--vv-height', `${height}px`);
    root.style.setProperty('--keyboard-inset', `${inset}px`);
    root.classList.toggle('has-keyboard', inset > 1);
  };

  const schedule = (): void => {
    if (frame) return;
    frame = window.requestAnimationFrame(sync);
  };

  vv.addEventListener('resize', schedule);
  vv.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  sync();
}

function handleHashChange(): void {
  routeNavigator?.();
}

installSheetViewportSync();
window.addEventListener('hashchange', handleHashChange);

void boot();
