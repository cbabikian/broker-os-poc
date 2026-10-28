# Home mini calendar header

## Delivered
- Month/year title and its small arrow link to `/calendar` with `search={{}}`, matching the sidebar reset: default Month view, current demo month (September 2026), default filters, no selected day or drawer.
- Accessible name and tooltip: "Open full calendar"; visible hover and keyboard-focus states using existing theme tokens.
- Month arrows remain independent siblings. Existing day dialog, Open in Calendar and +N more links are unchanged.
- No other Home, navigation, Calendar, dropdown, client-switcher, permission or seed-data changes.

## Files edited or added
- `src/components/foundation/MiniCalendar.tsx` — only the header title/link and arrow import changed.
- `src/prd03/calendar/miniCalendarCheck.py` — new retained browser regression tests.
- `roadmap.md` — completed task tracking.
- `mini-calendar-header-report.md` — this report.
- Project memory `mem://calendar-context` — saved the requested header/reset and preservation rules.

## Verification
- All 396 existing checks passed, including the unchanged `src/prd03/accessCheck.ts` (50 checks).
- Existing `src/prd03/calendar/navigationCheck.py` passed unchanged.
- New browser tests passed: header clears stale dates/views/filters; arrows change Home only; header from October still opens September's default Month; day dialog opens September 2 in Day view; keyboard activation after Dallas dropdown change opens default Month; +N more opens the selected day.
- Overflow testing uses a fixture in an isolated browser session only; app seed data is unchanged.
- Screenshots reviewed for default Month, independent arrows, and visible keyboard focus. Latest preview build: OK. Both browser suites reported no page errors.