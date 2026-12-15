import { LiveModePanel } from '../../features/live/LiveModePanel.js';
import { OnboardingChecklist } from '../../features/onboarding/OnboardingChecklist.js';
import { Button } from '../../shared/ui/Button.js';
import { Card, CardBody, CardHeader } from '../../shared/ui/Card.js';
import { EmptyState } from '../../shared/ui/EmptyState.js';
import './dashboard-overview.css';

function formatMoscowDate(now: Date): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(now);
}

export function DashboardOverviewPage() {
  const todayLabel = formatMoscowDate(new Date());

  return (
    <section className="dash-overview" aria-labelledby="dash-overview-title">
      <div className="dash-overview__toolbar">
        <div>
          <p className="ui-label">Overview</p>
          <h2 id="dash-overview-title" className="dash-overview__heading">
            Обзор
          </h2>
          <p className="dash-overview__date">{todayLabel} · Europe/Moscow</p>
        </div>
        <div className="dash-overview__toolbar-actions">
          <Button href="/app/market" variant="secondary" size="sm">
            Открыть рынок
          </Button>
        </div>
      </div>

      <LiveModePanel />

      <OnboardingChecklist />

      <div className="dash-overview__grid">
        <Card className="dash-panel--span-12">
          <CardHeader title="Рыночный снимок" />
          <CardBody>
            <EmptyState
              title="Инструменты не выбраны"
              description="После подключения источника закрепите стартовый набор на рынке. Котировки и график не показываются без реальных данных."
              action={<Button href="/app/market">Открыть рынок</Button>}
              secondaryAction={
                <Button href="/app/settings" variant="ghost">
                  Настройки источников
                </Button>
              }
            />
          </CardBody>
        </Card>
      </div>
    </section>
  );
}
