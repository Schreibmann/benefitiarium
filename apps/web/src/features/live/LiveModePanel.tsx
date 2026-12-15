import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../shared/ui/Badge.js';
import { Button } from '../../shared/ui/Button.js';
import { Card, CardBody, CardHeader } from '../../shared/ui/Card.js';
import { StatTile } from '../../shared/ui/StatTile.js';
import { StatusPlate, statusPlateToneFromLiveStatus } from '../../shared/ui/StatusPlate.js';
import {
  createLiveApiClient,
  type FavoriteItem,
  type LiveRuntimeSnapshot,
} from './live-api-client.js';
import './live-mode-panel.css';

const api = createLiveApiClient();

function isLiveOn(snapshot: LiveRuntimeSnapshot | null): boolean {
  if (snapshot === null) {
    return false;
  }
  return (
    snapshot.desiredStatus === 'RUNNING' ||
    snapshot.status === 'RUNNING' ||
    snapshot.status === 'STARTING' ||
    snapshot.status === 'DEGRADED'
  );
}

function formatDayChangePct(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

function dayChangeClassName(value: number): string {
  if (value > 0) {
    return 'live-mode-panel__day-change live-mode-panel__day-change--up';
  }
  if (value < 0) {
    return 'live-mode-panel__day-change live-mode-panel__day-change--down';
  }
  return 'live-mode-panel__day-change';
}

export function LiveModePanel() {
  const [snapshot, setSnapshot] = useState<LiveRuntimeSnapshot | null>(null);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [live, items] = await Promise.all([api.getLive(), api.listFavorites()]);
      setSnapshot(live);
      setFavorites(items);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Live status');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onStart(): Promise<void> {
    setBusy(true);
    try {
      setSnapshot(await api.startLive());
      setFavorites(await api.syncFavorites());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start Live');
    } finally {
      setBusy(false);
    }
  }

  async function onStop(): Promise<void> {
    setBusy(true);
    try {
      setSnapshot(await api.stopLive());
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to stop Live');
    } finally {
      setBusy(false);
    }
  }

  const liveOn = isLiveOn(snapshot);
  const transitioning = snapshot?.status === 'STARTING' || snapshot?.status === 'STOPPING';

  return (
    <div className="live-mode-stack">
      <Card className="live-mode-panel">
        <CardHeader
          title="Live Mode"
          action={
            snapshot ? (
              <StatusPlate
                tone={statusPlateToneFromLiveStatus(snapshot.status)}
                label={snapshot.status}
                live
              />
            ) : (
              <StatusPlate tone="neutral" label="UNKNOWN" live={false} />
            )
          }
        />
        <CardBody>
          <p className="live-mode-panel__hint">
            Live берёт только фьючерсы из избранного T-Invest. Меняйте список в приложении брокера —
            при старте Live избранное синхронизируется автоматически. Live Mode ≠ realtime графика.
          </p>
          <div className="live-mode-panel__actions">
            <Button
              type="button"
              size="sm"
              variant={liveOn ? 'secondary' : 'primary'}
              disabled={busy || transitioning}
              onClick={() => {
                void (liveOn ? onStop() : onStart());
              }}
            >
              {liveOn ? 'Stop Live' : 'Start Live'}
            </Button>
          </div>
          {snapshot ? (
            <div className="live-mode-panel__meta">
              <StatTile label="Favorites Sync" value={snapshot.favoriteCount} />
              <StatTile label="Active Leases" value={snapshot.strategyLeaseCount} />
              <StatTile label="Intervals" value={snapshot.analysisIntervals.join(', ') || '—'} />
            </div>
          ) : null}
          {snapshot?.lastError ? (
            <p className="live-mode-panel__error" role="alert">
              {snapshot.lastError}
            </p>
          ) : null}
          {error ? (
            <p className="live-mode-panel__error" role="alert">
              {error}
            </p>
          ) : null}
        </CardBody>
      </Card>

      <Card className="live-mode-panel live-mode-panel--favorites">
        <CardHeader title="T-Invest Favorites" action={<Badge>{favorites.length} items</Badge>} />
        <CardBody>
          {favorites.length === 0 ? (
            <div className="live-mode-panel__empty-block">
              <p className="live-mode-panel__empty-title">Избранное брокера пусто</p>
              <p className="live-mode-panel__empty">
                Добавьте фьючерсы в приложении T-Invest, затем запустите Live. Синхронизация
                происходит при старте.
              </p>
              <Button href="/app/market" variant="secondary" size="sm">
                Открыть рынок
              </Button>
            </div>
          ) : (
            <ul className="live-mode-panel__list">
              {favorites.map((item) => (
                <li key={item.instrumentUid}>
                  <strong>{item.ticker}</strong>
                  {item.dayChangePct !== null ? (
                    <span className={dayChangeClassName(item.dayChangePct)}>
                      {formatDayChangePct(item.dayChangePct)}
                    </span>
                  ) : (
                    <span className="live-mode-panel__day-change">—</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
