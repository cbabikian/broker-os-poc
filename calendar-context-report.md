# Calendar organizational-context implementation report

## Step 0 findings
- Transact already supplied the expandable navigation pattern, indented children and collapsed chevron behavior; Calendar reuses that pattern.
- Calendar and Manage had separate Office filters that changed their results. These redundant viewing selectors were removed; event-location and room fields remain.
- Existing standalone Manage, detail, new and edit URLs were preserved. My Calendar remains `/calendar`; Events & Training is `/calendar/events`.

## Delivered
- My Calendar consolidates personal events, Going/Maybe events and unanswered required invitations independently of organizational context, with an optional current-context overlay.
- Events & Training follows the shared organizational context, excludes personal events and combines category, publisher level, status, RSVP, dates and search filters in the URL.
- Manage lists, metrics, attention items and draft counts follow context and existing management permissions.
- Home Upcoming Events and organizational mini-calendar entries follow context; personal commitments and RSVPs remain independent.
- Calendar navigation has two children; the required-RSVP dot stays independent of selected context.
- Return links preserve originating page and filters. Unknown and obsolete query parameters are ignored.

## Files created or edited
### PRD-03
- `src/prd03/calendar/search.ts`
- `src/prd03/calendar/schedule.ts`
- `src/prd03/calendar/ContextLine.tsx`
- `src/prd03/calendar/contextCheck.ts`
- `src/prd03/calendar/CalendarPage.tsx`
- `src/prd03/calendar/ManagePage.tsx`
- `src/prd03/calendar/AspenRow.tsx`
- `src/prd03/calendar/EventPage.tsx`
- `src/prd03/calendar/EventForm.tsx`
- `src/prd03/aspen/aspen.ts`
- `src/prd03/home/homeFeed.ts`
### Foundation and routes
- `src/components/foundation/SideNav.tsx`
- `src/components/foundation/UpcomingEventsCard.tsx`
- `src/components/foundation/MiniCalendar.tsx`
- `src/routes/calendar.tsx`
- `src/routes/calendar_.events_.tsx`
- `src/routes/calendar_.manage.tsx`
- `src/routes/calendar_.events.new.tsx`
- `src/routes/index.tsx`
- `src/routes/__root.tsx` (app-specific fallback metadata)
### Project notes
- `AGENTS.md`: one factual architecture line identifying the split routes, centralized query/schedule helpers and check commands.
- `roadmap.md`
- `calendar-context-report.md`

The router's generated route tree updated automatically; it was not manually edited. Project memory records the requested context boundaries.

## Tests and verification
No existing test file was changed. Added `contextCheck.ts` with 43 checks for schedule sources, context overlays, discovery filters, eligibility versus visibility, Home scoping, nav-dot independence, Manage scoping and safe deep links. The combined-filter assertion also requires nonempty results.

All 396 checks passed across selfCheck (49), accessCheck (50), capacity (18), eventDetail (28), eventForm (38), events (23), manage (50), series (60), Home (37) and contextCheck (43). Latest observed preview build: OK.

Browser checks passed Agent Dallas visibility and RSVP restrictions, standalone event return, personal commitments across contexts, optional overlay, saving personal events, Broker personal creation and context-scoped Manage, filter URLs, Aspen summary, Home context switching and empty states, navigation collapse/dot placement, Admin brokerage-wide results, all four calendar views on both pages, old return-query links and Tasks. These checked flows reported no page errors.

Not separately browser-verified: every filter permutation and refresh persistence, clearing the required-RSVP dot through actual RSVP submissions, and the publish/cancel-to-Home-and-bell sequence. Existing automated suites cover their underlying rules. A previously reported intermittent direct-event hydration warning was not reproduced or conclusively diagnosed.

## Preserved boundaries and conflicts
- Organizational context changes visibility, not identity or management permissions. Home remains Melissa even when Viewing as changes capabilities.
- Client switcher, welcome dropdown behavior, Tasks, event-location/room fields, audience picker and notification rules remain unchanged.
- Existing Home card density remains three visible entries with five available in View all; layout was not expanded.
- No new backend or persistence strategy was introduced.