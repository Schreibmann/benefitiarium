import type { SourceIndex } from '@variance-authority/core/attribute';

/**
 * Component → declaration map for visual subjects (Landing / Dashboard).
 * Paths are relative to `apps/web` (Playwright cwd). Chromium CDP overlays
 * exact call sites when available; this index covers the rest.
 */
export const visualSourceIndex: SourceIndex = {
  App: [{ file: 'src/App.tsx', line: 29, via: 'function' }],
  AppProviders: [{ file: 'src/app/providers/AppProviders.tsx', line: 8, via: 'function' }],
  AppRouter: [{ file: 'src/pages/app/AppRouter.tsx', line: 61, via: 'function' }],
  AppShell: [{ file: 'src/widgets/app-shell/AppShell.tsx', line: 16, via: 'function' }],
  AppSidebar: [{ file: 'src/widgets/app-shell/AppSidebar.tsx', line: 16, via: 'function' }],
  AppTopbar: [{ file: 'src/widgets/app-shell/AppTopbar.tsx', line: 7, via: 'function' }],
  Badge: [{ file: 'src/shared/ui/Badge.tsx', line: 12, via: 'function' }],
  BrandMark: [{ file: 'src/shared/ui/BrandMark.tsx', line: 7, via: 'function' }],
  Button: [{ file: 'src/shared/ui/Button.tsx', line: 48, via: 'const' }],
  Card: [{ file: 'src/shared/ui/Card.tsx', line: 9, via: 'function' }],
  CardBody: [{ file: 'src/shared/ui/Card.tsx', line: 39, via: 'function' }],
  CardHeader: [{ file: 'src/shared/ui/Card.tsx', line: 23, via: 'function' }],
  DashboardOverviewPage: [
    { file: 'src/pages/dashboard/DashboardOverviewPage.tsx', line: 19, via: 'function' },
  ],
  DemoDataBadge: [{ file: 'src/shared/ui/Badge.tsx', line: 21, via: 'function' }],
  EmptyState: [{ file: 'src/shared/ui/EmptyState.tsx', line: 20, via: 'function' }],
  LandingPage: [{ file: 'src/pages/landing/LandingPage.tsx', line: 32, via: 'function' }],
  LiveModePanel: [{ file: 'src/features/live/LiveModePanel.tsx', line: 56, via: 'function' }],
  MarketStatusBadge: [{ file: 'src/shared/ui/MarketStatusBadge.tsx', line: 8, via: 'function' }],
  NavIcon: [{ file: 'src/widgets/app-shell/NavIcon.tsx', line: 7, via: 'function' }],
  OnboardingChecklist: [
    { file: 'src/features/onboarding/OnboardingChecklist.tsx', line: 24, via: 'function' },
  ],
  SkipLink: [{ file: 'src/shared/a11y/SkipLink.tsx', line: 8, via: 'function' }],
  ThemeProvider: [
    { file: 'src/features/theme-switch/ThemeProvider.tsx', line: 37, via: 'function' },
  ],
  ThemeSwitch: [{ file: 'src/features/theme-switch/ThemeSwitch.tsx', line: 8, via: 'function' }],
};
