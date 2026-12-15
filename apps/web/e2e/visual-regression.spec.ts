import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page, type Route, type TestInfo, test } from '@playwright/test';
import { assertUnchanged, driveBeforeTest, observe } from '@variance-authority/playwright-test';
import { visualSourceIndex } from './variance-source.js';

const VIEWPORT: { width: number; height: number } = { width: 1440, height: 900 };
const SPEC_DIR = dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_DIR = join(SPEC_DIR, 'visual-regression.spec.ts-snapshots');
const VA_BASELINES_DIR = join(SPEC_DIR, '..', '.variance', 'baselines');

const STOPPED_LIVE: {
  status: 'STOPPED';
  desiredStatus: 'STOPPED';
  favoriteCount: number;
  strategyLeaseCount: number;
  analysisIntervals: string[];
  lastError: null;
  updatedAt: string;
} = {
  status: 'STOPPED',
  desiredStatus: 'STOPPED',
  favoriteCount: 0,
  strategyLeaseCount: 0,
  analysisIntervals: ['5m', '1h'],
  lastError: null,
  updatedAt: '2026-01-15T12:00:00.000Z',
};

type ThemeMode = 'dark' | 'light';
type UpdateSnapshots = 'all' | 'none' | 'missing' | 'changed';

function snapshotFileName(name: string): string {
  return `${name}-chromium-${process.platform}.png`;
}

function hasBaseline(name: string): boolean {
  return existsSync(join(SNAPSHOT_DIR, snapshotFileName(name)));
}

/** Default VA path `{title}/{name}-{engine}` with subjectId `landing/dark` → `landing/dark-chromium.webp`. */
function vaBaselineFile(subjectId: string): string {
  const parts = subjectId.split('/').filter((part) => part !== '');
  const name = parts.at(-1) ?? subjectId;
  const titleParts = parts.slice(0, -1);
  return join(VA_BASELINES_DIR, ...titleParts, `${name}-chromium.webp`);
}

function hasVaBaseline(subjectId: string): boolean {
  return existsSync(vaBaselineFile(subjectId));
}

function shouldSkipMissingBaseline(name: string, updateSnapshots: UpdateSnapshots): boolean {
  if (hasBaseline(name)) {
    return false;
  }
  // Allow baseline creation only via explicit update (`--update-snapshots` → all/changed).
  // For 'none' and Playwright's default 'missing', skip so CI stays green without
  // every OS PNG committed yet (see docs/ui/VISUAL_REGRESSION.md).
  return updateSnapshots !== 'all' && updateSnapshots !== 'changed';
}

function shouldSkipMissingVaBaseline(subjectId: string, updateSnapshots: UpdateSnapshots): boolean {
  if (hasVaBaseline(subjectId)) {
    return false;
  }
  return updateSnapshots !== 'all' && updateSnapshots !== 'changed';
}

async function mockStableApis(page: Page): Promise<void> {
  await page.route('**/api/v1/live**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(STOPPED_LIVE),
    });
  });
  await page.route('**/api/v1/favorites**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
}

async function prepareStablePage(page: Page, theme: ThemeMode): Promise<void> {
  await page.addInitScript(
    ({ themeMode, onboardingKey, sidebarKey }) => {
      window.localStorage.setItem('benefitiarium.theme', themeMode);
      window.localStorage.setItem(sidebarKey, '0');
      window.localStorage.setItem(
        onboardingKey,
        JSON.stringify({
          'connect-market-data': 'not_started',
          watchlist: 'not_started',
          'instrument-history': 'not_started',
          'first-strategy': 'not_started',
          'sandbox-account': 'not_started',
          'sandbox-run': 'not_started',
        }),
      );
    },
    {
      themeMode: theme,
      onboardingKey: 'benefitiarium.onboarding.v1',
      sidebarKey: 'benefitiarium.sidebar.collapsed',
    },
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(VIEWPORT);
  await mockStableApis(page);
  // Freeze Date / reduced-motion for VA observe (same recipe as varianceFixtures).
  await driveBeforeTest(page);
}

async function assertTheme(page: Page, theme: ThemeMode): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function assertVarianceUnchanged(
  page: Page,
  locator: Locator,
  testInfo: TestInfo,
  subjectId: string,
): Promise<void> {
  if (shouldSkipMissingVaBaseline(subjectId, testInfo.config.updateSnapshots)) {
    testInfo.annotations.push({
      type: 'variance-skip',
      description: `Missing VA baseline ${vaBaselineFile(subjectId)}. Run: pnpm --filter @moex/web test:e2e:visual:accept`,
    });
    return;
  }

  const observation = await observe(page, locator, testInfo, {
    subjectId,
    source: visualSourceIndex,
    baselines: VA_BASELINES_DIR,
  });
  assertUnchanged(observation, { source: visualSourceIndex });
}

test.describe('Visual regression (UI-017)', () => {
  test.describe.configure({ mode: 'serial' });

  test('Landing dark', async ({ page }, testInfo) => {
    test.skip(
      shouldSkipMissingBaseline('landing-dark', testInfo.config.updateSnapshots),
      `Missing baseline ${snapshotFileName('landing-dark')}. Run: pnpm --filter @moex/web test:e2e:update-snapshots`,
    );
    await prepareStablePage(page, 'dark');
    await page.goto('/');
    await assertTheme(page, 'dark');
    const main = page.locator('#landing-main');
    await expect(main).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveScreenshot('landing-dark.png', {
      animations: 'disabled',
      caret: 'hide',
    });
    await assertVarianceUnchanged(page, main, testInfo, 'landing/dark');
  });

  test('Landing light', async ({ page }, testInfo) => {
    test.skip(
      shouldSkipMissingBaseline('landing-light', testInfo.config.updateSnapshots),
      `Missing baseline ${snapshotFileName('landing-light')}. Run: pnpm --filter @moex/web test:e2e:update-snapshots`,
    );
    await prepareStablePage(page, 'light');
    await page.goto('/');
    await assertTheme(page, 'light');
    const main = page.locator('#landing-main');
    await expect(main).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveScreenshot('landing-light.png', {
      animations: 'disabled',
      caret: 'hide',
    });
    await assertVarianceUnchanged(page, main, testInfo, 'landing/light');
  });

  test('Dashboard overview dark', async ({ page }, testInfo) => {
    test.skip(
      shouldSkipMissingBaseline('dashboard-dark', testInfo.config.updateSnapshots),
      `Missing baseline ${snapshotFileName('dashboard-dark')}. Run: pnpm --filter @moex/web test:e2e:update-snapshots`,
    );
    await prepareStablePage(page, 'dark');
    await page.goto('/app');
    await assertTheme(page, 'dark');
    const overview = page.locator('.dash-overview');
    await expect(page.locator('#dash-overview-title')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Live' })).toBeVisible();
    await expect(page).toHaveScreenshot('dashboard-dark.png', {
      animations: 'disabled',
      caret: 'hide',
      mask: [page.locator('.dash-overview__date')],
    });
    await assertVarianceUnchanged(page, overview, testInfo, 'dashboard/dark');
  });

  test('Dashboard overview light', async ({ page }, testInfo) => {
    test.skip(
      shouldSkipMissingBaseline('dashboard-light', testInfo.config.updateSnapshots),
      `Missing baseline ${snapshotFileName('dashboard-light')}. Run: pnpm --filter @moex/web test:e2e:update-snapshots`,
    );
    await prepareStablePage(page, 'light');
    await page.goto('/app');
    await assertTheme(page, 'light');
    const overview = page.locator('.dash-overview');
    await expect(page.locator('#dash-overview-title')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Live' })).toBeVisible();
    await expect(page).toHaveScreenshot('dashboard-light.png', {
      animations: 'disabled',
      caret: 'hide',
      mask: [page.locator('.dash-overview__date')],
    });
    await assertVarianceUnchanged(page, overview, testInfo, 'dashboard/light');
  });

  test('Dashboard overview dark mobile', async ({ page }, testInfo) => {
    test.skip(
      shouldSkipMissingBaseline('dashboard-dark-mobile', testInfo.config.updateSnapshots),
      `Missing baseline ${snapshotFileName('dashboard-dark-mobile')}. Run: pnpm --filter @moex/web test:e2e:update-snapshots`,
    );
    await prepareStablePage(page, 'dark');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/app');
    await assertTheme(page, 'dark');
    await expect(page.locator('#dash-overview-title')).toBeVisible();
    await expect(page).toHaveScreenshot('dashboard-dark-mobile.png', {
      animations: 'disabled',
      caret: 'hide',
      mask: [page.locator('.dash-overview__date')],
    });
  });

  test('Chart shell dark', async ({ page }, testInfo) => {
    test.skip(
      shouldSkipMissingBaseline('chart-dark', testInfo.config.updateSnapshots),
      `Missing baseline ${snapshotFileName('chart-dark')}. Run: pnpm --filter @moex/web test:e2e:update-snapshots`,
    );
    await prepareStablePage(page, 'dark');
    await page.route('**/api/v1/instruments/by-ticker/**', async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          instrumentUid: 'uid-ng',
          ticker: 'NG-12.26',
          name: 'Natural Gas',
          assetType: 'futures',
        }),
      });
    });
    await page.route('**/api/v1/instruments/futures**', async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ families: [] }),
      });
    });
    await page.route('**/api/v1/instruments/*/candles**', async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [] }),
      });
    });
    await page.route('**/api/v1/instruments/*/indicators/**', async (route: Route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [] }),
      });
    });
    await page.goto('/charts/NG-12.26');
    await assertTheme(page, 'dark');
    const chart = page.locator('.price-chart');
    await expect(chart).toBeVisible();
    await expect(page).toHaveScreenshot('chart-dark.png', {
      animations: 'disabled',
      caret: 'hide',
    });
  });
});
