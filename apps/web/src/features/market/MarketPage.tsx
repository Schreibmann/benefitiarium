import { useStore } from '@nanostores/react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '../../shared/ui/Badge.js';
import { Button } from '../../shared/ui/Button.js';
import { Card, CardBody, CardHeader } from '../../shared/ui/Card.js';
import { EmptyState } from '../../shared/ui/EmptyState.js';
import { ErrorState } from '../../shared/ui/ErrorState.js';
import { FormField } from '../../shared/ui/Input.js';
import { LoadingState } from '../../shared/ui/LoadingState.js';
import { Table } from '../../shared/ui/Table.js';
import { createChartApiClient } from '../chart/api-client.js';
import {
  familiesForCategory,
  futuresCatalogPersistent,
  futuresCatalogStatus,
  refreshFuturesCatalog,
} from '../chart/futures-catalog-store.js';
import type { FuturesFamilyContract, FuturesListCategory } from '../chart/types.js';
import { marketInstrumentPath } from './market-path.js';
import './market-page.css';

const CATEGORY_OPTIONS: Array<{ value: FuturesListCategory; label: string }> = [
  { value: 'commodity', label: 'Товарные' },
  { value: 'equity_index', label: 'Индексные' },
  { value: 'currency', label: 'Валютные' },
  { value: 'share', label: 'На акции' },
];

type FlatContract = {
  family: string;
  underlyingAssetName: string | null;
  contract: FuturesFamilyContract;
};

function formatExpiration(iso: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function MarketPage() {
  const client = useMemo(() => createChartApiClient(), []);
  const persisted = useStore(futuresCatalogPersistent);
  const catalogStatus = useStore(futuresCatalogStatus);
  const [category, setCategory] = useState<FuturesListCategory>('commodity');

  useEffect(() => {
    void refreshFuturesCatalog(client).catch(() => {
      // Status atom holds the error.
    });
  }, [client]);

  const families = useMemo(
    () => familiesForCategory(persisted.categories, category),
    [persisted.categories, category],
  );

  const rows = useMemo(() => {
    const list: FlatContract[] = [];
    for (const family of families) {
      for (const contract of family.contracts) {
        list.push({
          family: family.family,
          underlyingAssetName: family.underlyingAssetName,
          contract,
        });
      }
    }
    return list;
  }, [families]);

  const listLoading = catalogStatus.status === 'loading' && rows.length === 0;
  const listError = catalogStatus.error;

  return (
    <section className="market-page" aria-labelledby="market-page-title">
      <div className="market-page__toolbar">
        <div>
          <h2 id="market-page-title" className="market-page__heading">
            Рынок
          </h2>
          <p className="market-page__lede">
            Каталог фьючерсов MOEX. Выберите контракт, чтобы открыть страницу инструмента с графиком
            и history/realtime controls — не путать с chart-lab `/charts/:ticker`.
          </p>
        </div>
        <FormField label="Категория" htmlFor="market-category">
          <select
            id="market-category"
            className="ui-input"
            value={category}
            aria-label="Futures category"
            onChange={(event) => {
              const value = event.target.value;
              if (
                value !== 'commodity' &&
                value !== 'equity_index' &&
                value !== 'currency' &&
                value !== 'share'
              ) {
                return;
              }
              setCategory(value);
            }}
          >
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <Card>
        <CardHeader
          title="Контракты"
          action={
            catalogStatus.status === 'refreshing' ? <Badge tone="info">UPDATING</Badge> : null
          }
        />
        <CardBody>
          {listLoading ? <LoadingState label="Загрузка каталога…" /> : null}
          {!listLoading && listError !== null && rows.length === 0 ? (
            <ErrorState
              title="Каталог недоступен"
              description={listError}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    void refreshFuturesCatalog(client);
                  }}
                >
                  Повторить
                </Button>
              }
            />
          ) : null}
          {!listLoading && rows.length === 0 && listError === null ? (
            <EmptyState
              title="Нет контрактов в категории"
              description="Каталог пуст или источник рыночных данных ещё не подключён. Фиктивные котировки не показываем."
              action={<Button href="/app/settings">К настройкам</Button>}
            />
          ) : null}
          {rows.length > 0 ? (
            <Table caption={`Futures contracts · ${category}`}>
              <thead>
                <tr>
                  <th scope="col">Тикер</th>
                  <th scope="col">Семейство</th>
                  <th scope="col">Роль</th>
                  <th scope="col">Класс</th>
                  <th scope="col">Экспирация</th>
                  <th scope="col"> </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.contract.instrumentUid}>
                    <td>
                      <span className="market-page__ticker">{row.contract.ticker}</span>
                      <span className="market-page__name">{row.contract.name}</span>
                    </td>
                    <td>
                      {row.family}
                      {row.underlyingAssetName !== null && row.underlyingAssetName.length > 0
                        ? ` · ${row.underlyingAssetName}`
                        : ''}
                    </td>
                    <td>{row.contract.role}</td>
                    <td>{row.contract.classCode ?? '—'}</td>
                    <td>{formatExpiration(row.contract.expirationAt)}</td>
                    <td>
                      <Button
                        href={marketInstrumentPath(row.contract.ticker)}
                        variant="secondary"
                        size="sm"
                      >
                        Открыть
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : null}
          {listError !== null && rows.length > 0 ? (
            <p className="market-page__warn">Каталог устарел: {listError}</p>
          ) : null}
        </CardBody>
      </Card>
    </section>
  );
}
