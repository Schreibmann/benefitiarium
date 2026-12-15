# Layout Components

## `apps/web/src/widgets/app-shell/AppShell.tsx`

```tsx
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { SkipLink } from '../../shared/a11y/SkipLink.js';
import { useDrawerLayout } from '../../shared/a11y/use-drawer-layout.js';
import { AppSidebar } from './AppSidebar.js';
import { AppTopbar } from './AppTopbar.js';
import { pageTitleForPath } from './nav-items.js';
import { readSidebarCollapsedFromStorage, writeSidebarCollapsed } from './sidebar-state.js';
import './app-shell.css';

type Props = {
  pathname: string;
  children: ReactNode;
  storage?: Storage;
};

export function AppShell(props: Props) {
  const storage = props.storage ?? window.localStorage;
  const [collapsed, setCollapsed] = useState(() => readSidebarCollapsedFromStorage(storage));
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawerLayout = useDrawerLayout();

  useEffect(() => {
    writeSidebarCollapsed(storage, collapsed);
  }, [collapsed, storage]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((value) => !value);
  }, []);

  const toggleMobile = useCallback(() => {
    setMobileOpen((value) => !value);
  }, []);

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
  }, []);

  const shellClass = collapsed ? 'app-shell app-shell--collapsed' : 'app-shell';
  const sidebarInert = drawerLayout && !mobileOpen;

  return (
    <div className={shellClass}>
      <SkipLink targetId="app-main" />
      <AppSidebar
        pathname={props.pathname}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        inert={sidebarInert}
        onToggleCollapsed={toggleCollapsed}
        onNavigate={closeMobile}
        onCloseMobile={closeMobile}
      />
      <div className="app-shell__main">
        <AppTopbar
          title={pageTitleForPath(props.pathname)}
          mobileNavOpen={mobileOpen}
          onToggleMobileNav={toggleMobile}
        />
        <main className="app-shell__content" id="app-main" tabIndex={-1}>
          {props.children}
        </main>
      </div>
    </div>
  );
}
```

## `apps/web/src/widgets/app-shell/AppSidebar.tsx`

```tsx
import { ThemeSwitch } from '../../features/theme-switch/ThemeSwitch.js';
import { BrandMark } from '../../shared/ui/BrandMark.js';
import { NavIcon } from './NavIcon.js';
import { APP_NAV_ITEMS, type AppNavId, matchNavItem } from './nav-items.js';

type Props = {
  pathname: string;
  collapsed: boolean;
  mobileOpen: boolean;
  inert?: boolean;
  onToggleCollapsed: () => void;
  onNavigate: () => void;
  onCloseMobile: () => void;
};

export function AppSidebar(props: Props) {
  const active = matchNavItem(props.pathname);
  const activeId: AppNavId | null = active?.id ?? null;

  const classNames = [
    'app-sidebar',
    props.collapsed ? 'app-sidebar--collapsed' : null,
    props.mobileOpen ? 'app-sidebar--mobile-open' : null,
  ]
    .filter((value) => value !== null)
    .join(' ');

  return (
    <>
      {props.mobileOpen ? (
        <button
          type="button"
          className="app-sidebar__backdrop"
          aria-label="Close navigation"
          onClick={props.onCloseMobile}
        />
      ) : null}
      <aside
        className={classNames}
        aria-label="Primary"
        {...(props.inert === true ? { inert: true } : {})}
      >
        <div className="app-sidebar__brand">
          <BrandMark compact={props.collapsed} />
          <button
            type="button"
            className="app-sidebar__collapse"
            onClick={props.onToggleCollapsed}
            aria-label={props.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={props.collapsed ? 'Expand' : 'Collapse'}
          >
            {props.collapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="app-sidebar__nav" id="app-sidebar-nav">
          {APP_NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            const linkClass = isActive
              ? 'app-sidebar__link app-sidebar__link--active'
              : 'app-sidebar__link';
            return (
              <a
                key={item.id}
                href={item.href}
                className={linkClass}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                onClick={props.onNavigate}
              >
                <NavIcon id={item.id} />
                <span className="app-sidebar__label">{item.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="app-sidebar__footer">
          <div className="app-sidebar__status" title="Market data not connected">
            <span className="app-sidebar__status-dot" aria-hidden="true" />
            <span className="app-sidebar__status-text">Нет подключения к рынку</span>
          </div>
          <ThemeSwitch className="app-sidebar__theme" />
        </div>
      </aside>
    </>
  );
}
```

## `apps/web/src/widgets/app-shell/AppTopbar.tsx`

```tsx
type Props = {
  title: string;
  mobileNavOpen?: boolean;
  onToggleMobileNav: () => void;
};

export function AppTopbar(props: Props) {
  const menuExpanded = props.mobileNavOpen === true;

  return (
    <header className="app-topbar">
      <div className="app-topbar__left">
        <button
          type="button"
          className="app-topbar__menu"
          aria-label={menuExpanded ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuExpanded}
          aria-controls="app-sidebar-nav"
          onClick={props.onToggleMobileNav}
        >
          <span className="app-topbar__menu-icon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
        <div className="app-topbar__titles">
          <h1 className="app-topbar__title">{props.title}</h1>
          <p className="app-topbar__subtitle">BENEFITIARIUM</p>
        </div>
      </div>

      <div className="app-topbar__right">
        <label className="app-topbar__search">
          <span className="visually-hidden">Search instruments</span>
          <input
            type="search"
            placeholder="Поиск инструментов…"
            disabled
            aria-disabled="true"
            title="Instrument search arrives with Market UI"
          />
        </label>
        <button
          type="button"
          className="app-topbar__icon-btn"
          aria-label="Notifications"
          disabled
          title="Notifications — later stage"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 1 0-14 0v5l-2 2v1h18v-1l-2-2z"
            />
          </svg>
        </button>
        <div
          className="app-topbar__avatar"
          role="img"
          aria-label="Profile placeholder"
          title="Profile"
        >
          —
        </div>
      </div>
    </header>
  );
}
```

## `apps/web/src/widgets/app-shell/NavIcon.tsx`

```tsx
import type { AppNavId } from './nav-items.js';

type Props = {
  id: AppNavId;
};

export function NavIcon(props: Props) {
  switch (props.id) {
    case 'overview':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path fill="currentColor" d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />
        </svg>
      );
    case 'market':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path
            fill="currentColor"
            d="M4 18h2V9H4v9zm5 0h2V5H9v13zm5 0h2v-7h-2v7zm5 0h2V3h-2v15z"
          />
        </svg>
      );
    case 'analytics':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path
            fill="currentColor"
            d="M3.5 18.5 9 13l3.5 3.5L20.5 8l-1.4-1.4-6.6 6.6L9 10 2.1 17.1l1.4 1.4z"
          />
        </svg>
      );
    case 'signals':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path fill="currentColor" d="M12 3 4 19h16L12 3zm0 4.5 5.2 10H6.8L12 7.5z" />
        </svg>
      );
    case 'strategies':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path fill="currentColor" d="M7 3h10v4H7V3zm0 7h10v4H7v-4zm0 7h10v4H7v-4z" />
        </svg>
      );
    case 'backtesting':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path fill="currentColor" d="M12 4a8 8 0 1 0 7.75 10H17.6A6 6 0 1 1 12 6v4l5-5-5-5v4z" />
        </svg>
      );
    case 'trading':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path
            fill="currentColor"
            d="M7 7h10v2H7V7zm0 4h10v2H7v-2zm0 4h6v2H7v-2zM4 4h16v16H4V4z"
          />
        </svg>
      );
    case 'portfolio':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path fill="currentColor" d="M3 7h18v12H3V7zm4-3h10v2H7V4z" />
        </svg>
      );
    case 'sandbox':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path fill="currentColor" d="M4 4h16v4H4V4zm0 6h7v10H4V10zm9 0h7v10h-7V10z" />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="app-nav-icon">
          <path
            fill="currentColor"
            d="M19.1 12.9c0-.3.1-.6.1-.9s0-.6-.1-.9l2-1.5-2-3.5-2.4 1a7.4 7.4 0 0 0-1.6-.9l-.4-2.6H9.3l-.4 2.6c-.6.2-1.1.5-1.6.9l-2.4-1-2 3.5 2 1.5c0 .3-.1.6-.1.9s0 .6.1.9l-2 1.5 2 3.5 2.4-1c.5.4 1 .7 1.6.9l.4 2.6h5.4l.4-2.6c.6-.2 1.1-.5 1.6-.9l2.4 1 2-3.5-2-1.5zM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5z"
          />
        </svg>
      );
  }
}
```

## `apps/web/src/widgets/app-shell/nav-items.ts`

```ts
export type AppNavId =
  | 'overview'
  | 'market'
  | 'analytics'
  | 'signals'
  | 'strategies'
  | 'backtesting'
  | 'trading'
  | 'portfolio'
  | 'sandbox'
  | 'settings';

export type AppNavItem = {
  id: AppNavId;
  label: string;
  href: string;
  badgeCount?: number;
};

export const APP_NAV_ITEMS: readonly AppNavItem[] = [
  { id: 'overview', label: 'Обзор', href: '/app' },
  { id: 'market', label: 'Рынок', href: '/app/market' },
  { id: 'analytics', label: 'Аналитика', href: '/app/analytics' },
  { id: 'signals', label: 'Сигналы', href: '/app/signals' },
  { id: 'strategies', label: 'Стратегии', href: '/app/strategies' },
  { id: 'backtesting', label: 'Backtesting', href: '/app/backtesting' },
  { id: 'trading', label: 'Торговля', href: '/app/trading' },
  { id: 'portfolio', label: 'Портфель', href: '/app/portfolio' },
  { id: 'sandbox', label: 'Sandbox', href: '/admin/sandbox' },
  { id: 'settings', label: 'Настройки', href: '/app/settings' },
];

export function isAppPath(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/');
}

export function matchNavItem(pathname: string): AppNavItem | null {
  if (pathname === '/admin/sandbox' || pathname.startsWith('/admin/sandbox/')) {
    const sandbox = APP_NAV_ITEMS.find((item) => item.id === 'sandbox');
    return sandbox ?? null;
  }

  let best: AppNavItem | null = null;
  for (const item of APP_NAV_ITEMS) {
    if (item.id === 'sandbox') {
      continue;
    }
    if (pathname === item.href) {
      return item;
    }
    if (item.href !== '/app' && pathname.startsWith(`${item.href}/`)) {
      if (best === null || item.href.length > best.href.length) {
        best = item;
      }
    }
  }
  if (pathname === '/app' || pathname.startsWith('/app/')) {
    const overview = APP_NAV_ITEMS.find((item) => item.id === 'overview');
    return best ?? overview ?? null;
  }
  return best;
}

export function pageTitleForPath(pathname: string): string {
  const item = matchNavItem(pathname);
  if (item === null) {
    return 'BENEFITIARIUM';
  }
  if (item.id === 'overview') {
    return 'Обзор';
  }
  if (item.id === 'market' && pathname.startsWith('/app/market/')) {
    return 'Инструмент';
  }
  return item.label;
}
```

## `apps/web/src/widgets/app-shell/sidebar-state.ts`

```ts
export const SIDEBAR_STORAGE_KEY = 'benefitiarium.sidebar.collapsed';

export function readSidebarCollapsed(raw: string | null): boolean {
  return raw === '1' || raw === 'true';
}

export function writeSidebarCollapsed(storage: Storage, collapsed: boolean): void {
  storage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
}

export function readSidebarCollapsedFromStorage(storage: Storage): boolean {
  return readSidebarCollapsed(storage.getItem(SIDEBAR_STORAGE_KEY));
}
```

## `apps/web/src/widgets/app-shell/app-shell.css`

```css
.app-shell {
  --app-sidebar-current: var(--sidebar-width);
  display: grid;
  grid-template-columns: var(--app-sidebar-current) minmax(0, 1fr);
  min-height: 100vh;
  background: var(--bg-canvas);
  color: var(--text-primary);
}

.app-shell--collapsed {
  --app-sidebar-current: var(--sidebar-collapsed);
}

.app-shell__main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 100vh;
}

.app-shell__content {
  flex: 1;
  padding: var(--content-pad-desktop);
  overflow: auto;
}

.app-sidebar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--bg-sidebar);
  border-right: 1px solid var(--border-subtle);
}

.app-sidebar__brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: var(--topbar-height);
  padding: 0 var(--space-4);
  border-bottom: 1px solid var(--border-subtle);
}

.app-sidebar__collapse {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  cursor: pointer;
}

.app-sidebar__collapse:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.app-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
  padding: var(--space-4) var(--space-3);
  overflow: auto;
}

.app-sidebar__link {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 40px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-control);
  color: var(--text-secondary);
  text-decoration: none;
  transition:
    background-color var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

.app-sidebar__link:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.app-sidebar__link--active {
  background: var(--brand-soft);
  color: var(--brand-primary);
}

.app-sidebar__link--active:hover {
  color: var(--brand-hover);
}

.app-nav-icon {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
}

.app-sidebar__label {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
}

.app-sidebar__footer {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  border-top: 1px solid var(--border-subtle);
}

.app-sidebar__status {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
  padding: 0 var(--space-2);
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-elevated);
  color: var(--text-muted);
  font-size: var(--font-size-xs);
}

.app-sidebar__status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--warning);
}

.app-sidebar__theme {
  width: 100%;
  justify-content: center;
}

.app-sidebar__backdrop {
  display: none;
}

.app-shell--collapsed .app-sidebar__label,
.app-shell--collapsed .app-sidebar__status-text,
.app-shell--collapsed .theme-switch__text {
  display: none;
}

.app-shell--collapsed .app-sidebar__brand {
  justify-content: center;
  padding: 0 var(--space-2);
}

.app-shell--collapsed .app-sidebar__collapse {
  display: none;
}

.app-shell--collapsed .app-sidebar__link {
  justify-content: center;
  padding: 0;
}

.app-shell--collapsed .app-sidebar__footer {
  padding: var(--space-3) var(--space-2);
}

.app-shell--collapsed .app-sidebar__status {
  justify-content: center;
}

.app-shell--collapsed .app-sidebar__theme {
  padding: 0;
  min-width: 40px;
}

.app-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: var(--topbar-height);
  padding: 0 var(--content-pad-desktop);
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.app-topbar__left,
.app-topbar__right {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.app-topbar__menu {
  display: none;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-control);
  background: var(--bg-elevated);
  color: var(--text-primary);
  cursor: pointer;
}

.app-topbar__menu-icon {
  display: grid;
  gap: 3px;
  width: 16px;
}

.app-topbar__menu-icon span {
  display: block;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
}

.app-topbar__titles {
  min-width: 0;
}

.app-topbar__title {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
}

.app-topbar__subtitle {
  color: var(--text-muted);
  font-size: var(--font-size-xs);
}

.app-topbar__search input {
  width: min(280px, 36vw);
  height: var(--control-height);
  padding: 0 var(--space-4);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-control);
  background: var(--bg-canvas);
  color: var(--text-muted);
}

.app-topbar__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-control);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  cursor: not-allowed;
}

.app-topbar__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid var(--border-subtle);
  background: var(--brand-soft);
  color: var(--brand-primary);
  font-weight: var(--font-weight-semibold);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Tablet + mobile (≤1279): drawer navigation */
@media (max-width: 1279px) {
  .app-shell,
  .app-shell--collapsed {
    --app-sidebar-current: 0px;
    grid-template-columns: 1fr;
  }

  .app-sidebar {
    position: fixed;
    left: 0;
    top: 0;
    width: min(var(--sidebar-width), 86vw);
    transform: translateX(-105%);
    transition: transform var(--motion-panel) ease;
    box-shadow: var(--shadow-soft);
  }

  .app-sidebar--mobile-open {
    transform: translateX(0);
  }

  .app-sidebar__backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 15;
    border: 0;
    background: rgb(11 15 21 / 48%);
    cursor: pointer;
  }

  .app-sidebar__collapse {
    display: none;
  }

  .app-topbar__menu {
    display: inline-flex;
  }

  .app-topbar,
  .app-shell__content {
    padding-left: var(--content-pad-compact);
    padding-right: var(--content-pad-compact);
  }

  .app-topbar__search input {
    width: min(180px, 28vw);
  }
}

/* Mobile (≤767): compact topbar */
@media (max-width: 767px) {
  .app-topbar__search {
    display: none;
  }

  .app-topbar__subtitle {
    display: none;
  }

  .app-topbar__title {
    font-size: var(--font-size-xl);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-sidebar {
    transition: none;
  }
}
```
