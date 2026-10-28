<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- BOS-PRD-03 code/data live in `src/prd03/`. Permissions compose through `can()`/wrappers in `permissions.ts`, never inline role checks.
- Client, signed identity, organizational view and permissions remain separate. `HomeStateProvider` in `__root` holds in-memory role/context/client state; `bridge.ts` maps existing Role/OfficeId values without changing them.
- Dates use `DEMO_TODAY` through `today()`. Event lists use `events/visibility.ts` (`getVisibleEvents`); categories are configured in `events/categories.ts`.
- My Calendar, Home personal schedule and Calendar Aspen week summaries use signed-person `calendar/projection.ts` entries. Home adds its organizational overlay; computed entries never persist duplicate records. Legacy `mySchedule` remains for compatibility tests, not these surfaces.
- `calendar/schedule.ts` composes discovery/context rules; `calendar/search.ts` preserves return destinations. `events/rsvp.ts` centralizes RSVP/roster rules; shared `EventDetail` serves drawers and standalone pages. `events/series.ts` centralizes recurring exceptions, splits, cancellation, rescheduling and reinstatement.
- Resources bridge through `resourceItem` into `can()`. `resources/hub.ts` owns catalog computations/URLs; drawers are URL-driven. `resources/availability.ts` owns availability/name visibility; direct detail access never broadens catalog permissions.
- `resources/reservations.ts` owns open-booking rules/effects, `reservationActions.ts` writes. `resources/shifts.ts` owns shift rules/history, `shiftActions.ts` writes. Their projections are read-only renderer bridges, never events/RSVPs; week/month/detail share slot actions.
- Resource configuration uses `manage.ts`/`manageActions.ts`; management lists ignore viewing context and preserve existing rules/slots. `rules.ts`/`rulesActions.ts` own templates/impact/effects: regeneration replaces only future unassigned template slots, never bookings, assigned, manual or legacy slots.
- `roster.ts`/`rosterActions.ts` use owning-unit `can(administer|configure)`; overrides reuse `signupCheck`, and `visibleShiftData` hides draft slots from non-managers.
- Event-resource links store only `location.resourceId`; `resources/eventHolds.ts` computes read-only holds/conflicts. Reinstate/publish reuse hard hold checks; edits/cancellation move/free holds without writing reservations.
- Resource migrations preserve catalog edits, bookings and held slots; v7 changes only descriptions exactly matching original seeds. Separate stores prevent event reseeding. Explicit reset reseeds all three stores.
- Subdirectories have their own `AGENTS.md`; read `src/prd03/tasks/AGENTS.md` before changing Tasks.

## Modules, routes and stores
- Modules: `calendar/` (projection/views/context), `events/` (events/RSVP/recurrence), `resources/` (catalog/bookings/shifts/roster/rules), `tasks/` (tasking/polls/transactions/oversight); `home/` and `aspen/` compose summaries.
- Routes: `/` Home; `/calendar` My Calendar; `/calendar/events` Events & Training; `/calendar/manage`; `/calendar/events/new`; `/calendar/events/$eventId`; `/calendar/events/$eventId/edit`; `/calendar/resources`; `/calendar/resources/manage`; `/calendar/resources/new`; `/calendar/resources/$resourceId`; `/calendar/resources/$resourceId/edit`; `/tasks`; `/tasks/sent`; `/tasks/department`; `/tasks/new`; `/tasks/new-poll`; `/tasks/$taskId`; `/tasks/transact`. Underscores in route filenames detach standalone pages from parent layouts; they are not URL characters.
- localStorage keys: `bos.prd03.data` v11 (org/people/events/RSVP/shared notices/audit), `bos.prd03.resources` v7 (resources/reservations/shifts), `bos.prd03.tasks` v6 (tasks/assignments/departments/groups/comments/history and attached transaction snapshots). Transaction samples remain read-only module data. Home state resets on refresh.

## Regression commands
No special photo-import loader flag is needed with Bun. Run every suite:
```sh
bun src/prd03/selfCheck.ts
bun src/prd03/accessCheck.ts
bun src/prd03/calendar/contextCheck.ts
bun src/prd03/home/homeCheck.ts
bun src/prd03/events/eventsCheck.ts
bun src/prd03/events/eventDetailCheck.ts
bun src/prd03/events/seriesCheck.ts
bun src/prd03/events/eventFormCheck.ts
bun src/prd03/events/manageCheck.ts
bun src/prd03/events/capacityCheck.ts
```
Retained browser suites (preview at localhost:8080):
```sh
python3 src/prd03/calendar/navigationCheck.py
python3 src/prd03/calendar/miniCalendarCheck.py
```
