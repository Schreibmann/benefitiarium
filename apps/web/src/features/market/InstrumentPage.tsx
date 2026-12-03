import { useStore } from '@nanostores/react';
import { lazy, type KeyboardEvent as ReactKeyboardEvent, Suspense, useId, useState } from 'react';
import { nextTabIndex, tabKeyDirection } from '../../shared/a11y/tab-keyboard.js';
import { Badge } from '../../shared/ui/Badge.js';
import { Button } from '../../shared/ui/Button.js';
import { Card, CardBody, CardHeader } from '../../shared/ui/Card.js';
import { EmptyState } from '../../shared/ui/EmptyState.js';
import { LoadingState } from '../../shared/ui/LoadingState.js';
import { findContractContextInCatalog } from '../chart/chart-instrument.js';
import { futuresCatalogPersistent } from '../chart/futures-catalog-store.js';
import './instrument-page.css';

const PriceChartApp = lazy(async () => {
  const module = await import('../chart/PriceChartApp.js');
  return { default: module.PriceChartApp };
});

type InstrumentPanelTab = 'overview' | 'analytics' | 'signals' | 'history';

const PANEL_TABS: InstrumentPanelTab[] = ['overview', 'analytics', 'signals', 'history'];

type Props = {
  initialTicker: string;
};

function panelLabel(tab: InstrumentPanelTab): string {
  switch (tab) {
    case 'overview':
      return 'Обзор';
    case 'analytics':
      return 'Аналитика';
    case 'signals':
      return 'Сигналы';
    case 'history':
      return 'История';
  }
}

function formatExpiration(iso: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function OverviewPanel(props: { ticker: string }) {
  const catalog = useStore(futuresCatalogPersistent);
  const ctx = findContractContextInCatalog(catalog.categories, props.ticker);

  if (ctx === null) {
    return (
      <EmptyState
        title="Спецификация ещё не в каталоге"
        description="После загрузки futures-каталога здесь появятся класс, базовый актив и экспирация. Continuous/synthetic ряды будут помечены явно."
      />
    );
  }

  return (
    <dl className="instrument-page__spec">
      <div>
        <dt>Тикер</dt>
        <dd>{ctx.contract.ticker}</dd>
      </div>
      <div>
        <dt>Название</dt>
        <dd>{ctx.contract.name}</dd>
      </div>
      <div>
        <dt>Класс</dt>
        <dd>{ctx.contract.classCode ?? '—'}</dd>
      </div>
      <div>
        <dt>Семейство / underlying</dt>
        <dd>
          {ctx.family.family}
          {ctx.family.underlyingAssetName !== null && ctx.family.underlyingAssetName.length > 0
            ? ` · ${ctx.family.underlyingAssetName}`
            : ''}
        </dd>
      </div>
      <div>
        <dt>Категория</dt>
        <dd>{ctx.category}</dd>
      </div>
      <div>
        <dt>Роль</dt>
        <dd>{ctx.contract.role}</dd>
      </div>
      <div>
        <dt>Экспирация</dt>
        <dd>{formatExpiration(ctx.contract.expirationAt)}</dd>
      </div>
      <div>
        <dt>Статус контракта</dt>
        <dd>
          <Badge tone={ctx.contract.isActive ? 'positive' : 'neutral'}>
            {ctx.contract.isActive ? 'ACTIVE' : 'INACTIVE'}
          </Badge>
        </dd>
      </div>
      <div>
        <dt>Исполнимость</dt>
        <dd>Биржевой контракт (не synthetic continuous)</dd>
      </div>
    </dl>
  );
}

export function InstrumentPage(props: Props) {
  const tabsId = useId();
  const [tab, setTab] = useState<InstrumentPanelTab>('overview');
  const [ticker, setTicker] = useState(props.initialTicker);

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const direction = tabKeyDirection(event.key);
    if (direction === 'none') {
      return;
    }
    event.preventDefault();
    const current = PANEL_TABS.indexOf(tab);
    const nextTab = PANEL_TABS[nextTabIndex(current, PANEL_TABS.length, direction)];
    if (nextTab !== undefined) {
      setTab(nextTab);
    }
  };

  return (
    <section className="instrument-page" aria-labelledby="instrument-page-title">
      <div className="instrument-page__toolbar">
        <div>
          <p className="instrument-page__eyebrow">Market · Instrument</p>
          <h2 id="instrument-page-title" className="instrument-page__heading">
            Страница инструмента
          </h2>
          <p className="instrument-page__lede">
            {ticker}: график, timeframe и Start/Stop realtime для одного инструмента. Подписка CHART
            lease — только display; Independent Live Mode этой кнопкой не останавливается.
          </p>
        </div>
        <Button href="/app/market" variant="ghost" size="sm">
          Каталог рынка
        </Button>
      </div>

      <Card className="instrument-page__chart-card">
        <CardBody>
          <Suspense fallback={<LoadingState label="Загрузка графика…" />}>
            <PriceChartApp
              initialTicker={props.initialTicker}
              pathBase="/app/market"
              variant="embedded"
              realtimeControl="manual"
              onTickerChange={setTicker}
            />
          </Suspense>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Связанные панели" />
        <CardBody>
          <div
            className="instrument-page__tabs"
            role="tablist"
            aria-label="Instrument related panels"
          >
            {PANEL_TABS.map((item) => {
              const selected = item === tab;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  id={`${tabsId}-${item}`}
                  aria-selected={selected}
                  aria-controls={`${tabsId}-panel`}
                  tabIndex={selected ? 0 : -1}
                  className={
                    selected
                      ? 'instrument-page__tab instrument-page__tab--active'
                      : 'instrument-page__tab'
                  }
                  onClick={() => setTab(item)}
                  onKeyDown={onTabKeyDown}
                >
                  {panelLabel(item)}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${tabsId}-panel`}
            aria-labelledby={`${tabsId}-${tab}`}
            className="instrument-page__panel"
          >
            {tab === 'overview' ? <OverviewPanel ticker={ticker} /> : null}
            {tab === 'analytics' ? (
              <EmptyState
                title="Аналитика по инструменту"
                description="Индикаторы, уровни и паттерны появятся здесь. Fibonacci pivots и horizontal volume уже на графике выше."
              />
            ) : null}
            {tab === 'signals' ? (
              <EmptyState
                title="Нет сигналов по инструменту"
                description="Сигнал — аналитический результат, не заявка. Лента сигналов: /app/signals."
                action={
                  <Button href="/app/signals" variant="secondary" size="sm">
                    К сигналам
                  </Button>
                }
              />
            ) : null}
            {tab === 'history' ? (
              <EmptyState
                title="Покрытие истории"
                description="История подгружается REST-запросом при открытии инструмента. Realtime не заменяет history seed и остаётся fallback при REJECTED/error."
              />
            ) : null}
          </div>
        </CardBody>
      </Card>
    </section>
  );
}
