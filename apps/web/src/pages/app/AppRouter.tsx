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
