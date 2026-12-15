# Page dependency trees

## /app (Overview)

Entry: apps/web/src/pages/dashboard/DashboardOverviewPage.tsx
Dependencies:

- apps/web/src/pages/dashboard/dashboard-overview.css
- apps/web/src/features/live/LiveModePanel.tsx
- apps/web/src/features/onboarding/OnboardingChecklist.tsx
- apps/web/src/shared/ui/Badge.tsx
- apps/web/src/shared/ui/Button.tsx
- apps/web/src/shared/ui/Card.tsx
- apps/web/src/shared/ui/EmptyState.tsx
- apps/web/src/shared/ui/MarketStatusBadge.tsx
- apps/web/src/widgets/app-shell/AppShell.tsx
  - apps/web/src/widgets/app-shell/AppSidebar.tsx
  - apps/web/src/widgets/app-shell/AppTopbar.tsx
  - apps/web/src/widgets/app-shell/nav-items.ts
  - apps/web/src/widgets/app-shell/app-shell.css
- apps/web/src/shared/styles/tokens.css
- apps/web/src/shared/styles/base.css

## / (Landing)

Entry: apps/web/src/pages/landing/LandingPage.tsx
Dependencies:

- apps/web/src/pages/landing/landing.css
- apps/web/src/features/theme-switch/ThemeSwitch.tsx
- apps/web/src/shared/ui/BrandMark.tsx
- apps/web/src/shared/ui/Button.tsx
- apps/web/src/shared/ui/Badge.tsx
- apps/web/src/shared/ui/Card.tsx

## /app/market

Entry: apps/web/src/features/market/MarketPage.tsx
Dependencies:

- apps/web/src/widgets/app-shell/*
- apps/web/src/shared/ui/*
