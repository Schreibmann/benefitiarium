# Extractable components

## AppShell

- Source: `apps/web/src/widgets/app-shell/AppShell.tsx`
- Category: layout
- Description: App chrome with sidebar + topbar + main content
- Extractable props: pathname (string), children
- Hardcoded: skip links, theme wiring via providers

## AppSidebar

- Source: `apps/web/src/widgets/app-shell/AppSidebar.tsx`
- Category: layout
- Description: Collapsible sidebar navigation with BrandMark
- Extractable props: pathname (string), collapsed (boolean), mobileOpen (boolean)
- Hardcoded: nav item labels, icons, collapse control

## AppTopbar

- Source: `apps/web/src/widgets/app-shell/AppTopbar.tsx`
- Category: layout
- Description: Page title top bar with disabled search/notifications
- Extractable props: title (string), mobileNavOpen (boolean)
- Hardcoded: search placeholder, notification button, avatar placeholder

## BrandMark

- Source: `apps/web/src/shared/ui/BrandMark.tsx`
- Category: basic
- Description: Logo glyph + BENEFITIARIUM wordmark linking home
- Extractable props: compact (boolean)
- Hardcoded: glyph bars, brand name, href /
