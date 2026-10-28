# Calendar navigation reset report

## Step 0 diagnosis
Sidebar child links omitted an explicit search reset, allowing compatible Calendar URL state to remain on same-route navigation. The Calendar parent only toggled the submenu; it did not navigate. Calendar derives view, date and filters from validated URL parameters, defaulting to Month and DEMO_TODAY when absent. It does not restore these from localStorage. The event drawer is local state rather than URL or persisted state.

Home's dropdown changes only the organizational context (plus existing loading/toast behavior). It does not set Calendar dates or views. Home mini-calendar day actions intentionally supply a day and date; those links remain unchanged.

## Changes
- Sidebar Calendar parent, My Calendar and Events & Training explicitly clear search parameters, restoring the default Month, current demo month and filters.
- Parent label opens My Calendar and expands its submenu; its chevron remains a separate expand/collapse control with the existing styling.
- Completed Calendar navigation closes a selected event drawer, including same-URL navigation. Event return query state remains intact.
- Current month means September 2026 in this fixed-date prototype, consistently using the existing demo clock rather than introducing the wall-clock month.

## Files edited or added
- `src/components/foundation/SideNav.tsx`
- `src/prd03/calendar/CalendarPage.tsx`
- `src/prd03/calendar/navigationCheck.py` (new retained browser regression checks)
- `roadmap.md`
- `calendar-navigation-report.md`

Project memory records the requested sidebar-entry behavior. No Home, dropdown, client switcher, permission, persistence, route metadata or existing test files were changed.

## Test results
All 396 existing checks passed, including accessCheck. No existing test expectation was updated.

New browser regression checks passed: Dallas dropdown then Calendar parent; re-entry after Week/Day/Agenda; same-route stale date/search/source clearing; parent expansion; Events & Training reset; Home mini-calendar day link; explicit parameter deep link; full event-page return preserving day/date/source. Checked browser flows had no page errors. The default full-month screenshot was inspected. Latest observed preview build: OK.

The existing Home greeting time-zone hydration mismatch appeared in historical preview telemetry, but did not reproduce in the fresh browser checks and was left untouched as unrelated to this scoped change.