# Routes

Source: `apps/web/src/App.tsx` + `apps/web/src/pages/app/AppRouter.tsx`

| Path                  | Component             | Layout           |
| --------------------- | --------------------- | ---------------- |
| `/`                   | LandingPage           | standalone       |
| `/app`                | DashboardOverviewPage | AppShell         |
| `/app/market`         | MarketPage            | AppShell         |
| `/app/market/:ticker` | InstrumentPage        | AppShell         |
| `/app/signals`        | SignalsPage           | AppShell         |
| `/app/strategies`     | StrategiesPage        | AppShell         |
| `/app/backtesting`    | BacktestingPage       | AppShell         |
| `/app/trading`        | TradingPage           | AppShell         |
| `/app/portfolio`      | PortfolioPage         | AppShell         |
| `/app/analytics`      | AppSectionPlaceholder | AppShell         |
| `/app/settings`       | AppSectionPlaceholder | AppShell         |
| `/charts[/:ticker]`   | PriceChartApp         | standalone       |
| `/admin/sandbox`      | SandboxAdminApp       | standalone admin |

## Router source

# Router files

## `apps/web/src/App.tsx`

```tsx
import { lazy, Suspense } from 'react';
import { AppProviders } from './app/providers/AppProviders.js';
import { AppRouter } from './pages/app/AppRouter.js';
import { LandingPage } from './pages/landing/LandingPage.js';
import { isAppPath } from './widgets/app-shell/nav-items.js';

const SandboxAdminApp = lazy(async () => {
  const module = await import('./features/admin/sandbox/SandboxAdminApp.js');
  return { default: module.SandboxAdminApp };
});

const PriceChartApp = lazy(async () => {
  const module = await import('./features/chart/PriceChartApp.js');
  return { default: module.PriceChartApp };
});

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin/sandbox' || pathname.startsWith('/admin/sandbox/');
}

function isChartPath(pathname: string): boolean {
  return pathname === '/charts' || pathname.startsWith('/charts/');
}

function RouteFallback() {
  return <main className="route-fallback">Loading…</main>;
}

export function App() {
  const pathname = window.location.pathname;

  if (isAdminPath(pathname)) {
    return (
      <AppProviders>
        <Suspense fallback={<RouteFallback />}>
          <SandboxAdminApp />
        </Suspense>
      </AppProviders>
    );
  }

  if (isChartPath(pathname)) {
    const parts = pathname.split('/').filter((part) => part.length > 0);
    const tickerFromPath = parts.length >= 2 ? decodeURIComponent(parts[1] ?? '') : undefined;
    return (
      <AppProviders>
        <Suspense fallback={<RouteFallback />}>
          <PriceChartApp
            initialTicker={
              tickerFromPath && tickerFromPath.length > 0 ? tickerFromPath : 'NG-12.26'
            }
          />
        </Suspense>
      </AppProviders>
    );
  }

  if (isAppPath(pathname)) {
    return (
      <AppProviders>
        <AppRouter pathname={pathname} />
      </AppProviders>
    );
  }

  return (
    <AppProviders>
      <LandingPage />
    </AppProviders>
  );
}
```

## `apps/web/src/pages/app/AppRouter.tsx`

```tsx
import { BacktestingPage } from '../../features/backtesting/BacktestingPage.js';
import { InstrumentPage } from '../../features/market/InstrumentPage.js';
import { MarketPage } from '../../features/market/MarketPage.js';
import { parseMarketTicker } from '../../features/market/market-path.js';
import { SignalsPage } from '../../features/signals/SignalsPage.js';
import { StrategiesPage } from '../../features/strategies/StrategiesPage.js';
import { PortfolioPage } from '../../features/trading/PortfolioPage.js';
import { TradingPage } from '../../features/trading/TradingPage.js';
import { AppShell } from '../../widgets/app-shell/AppShell.js';
import { matchNavItem } from '../../widgets/app-shell/nav-items.js';
import { DashboardOverviewPage } from '../dashboard/DashboardOverviewPage.js';
import { AppSectionPlaceholder } from './AppSectionPlaceholder.js';

type Props = {
  pathname: string;
};

function sectionBody(pathname: string) {
  const item = matchNavItem(pathname);
  if (item === null || item.id === 'overview') {
    return <DashboardOverviewPage />;
  }
  if (item.id === 'market') {
    const ticker = parseMarketTicker(pathname);
    if (ticker !== null) {
      return <InstrumentPage initialTicker={ticker} />;
    }
    return <MarketPage />;
  }
  if (item.id === 'signals') {
    return <SignalsPage />;
  }
  if (item.id === 'strategies') {
    return <StrategiesPage />;
  }
  if (item.id === 'backtesting') {
    return <BacktestingPage />;
  }
  if (item.id === 'trading') {
    return <TradingPage />;
  }
  if (item.id === 'portfolio') {
    return <PortfolioPage />;
  }
  if (item.id === 'sandbox') {
    return (
      <AppSectionPlaceholder
        title="Sandbox"
        description="Sandbox Admin opens at /admin/sandbox and stays behind the ADMIN token."
      />
    );
  }
  return (
    <AppSectionPlaceholder
      title={item.label}
      description={`${item.label} UI arrives in a later stage. Empty state only — no demo data.`}
    />
  );
}

export function AppRouter(props: Props) {
  return <AppShell pathname={props.pathname}>{sectionBody(props.pathname)}</AppShell>;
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
