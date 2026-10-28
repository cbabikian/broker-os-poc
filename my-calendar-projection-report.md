# My Calendar: signed-person projection

## Step 0 findings
- Previously My Calendar called `mySchedule()` with the demo acting actor, composing personal events, Going/Maybe RSVP events, unanswered required RSVP invitations and an optional organizational overlay through existing visibility/recurrence helpers.
- Personal, attending and unanswered-invitation sources previously defaulted on. Context overlay defaulted off.
- RSVP records are keyed by event/person, with `occurrenceDate: null` applying to a one-off or whole series. A date-specific response overrides the series response for that occurrence.
- Home and Aspen also use legacy `mySchedule()`. That helper and its tests remain unchanged to preserve those surfaces.

## Changes
- My Calendar now reads the actual signed-in person, not the demo Viewing as actor, for its computed personal/attending/assigned schedule.
- Three default-on adapters provide linked source entries. Invitations and selected-context events are optional, default-off overlays. No duplicate records or new persistence keys were added.
- Required assignment uses audience membership without requiring an RSVP. Annual Compliance Refresher and Monday Sales Meeting have the data-only required flag; data version is 10.
- Context line appears on My Calendar only when the selected-context overlay is enabled. Discovery retains its existing context line and behavior.
- Original event details/actions are reused, with an owning-unit label in My Calendar’s drawer and agenda. My Calendar agenda text wraps to remain readable beside the new sources; discovery agenda styling is preserved.

## Every file edited for this amendment
1. `src/prd03/calendar/projection.ts` — new computed-entry adapter registry and optional overlays.
2. `src/prd03/calendar/CalendarPage.tsx` — signed-person reads, source controls, conditional context line and origin-labelled agenda/drawer.
3. `src/prd03/calendar/EventDrawer.tsx` — optional owning-unit label, absent for existing callers.
4. `src/prd03/types.ts` — optional data-only attendance mode.
5. `src/prd03/events/seedEvents.ts` — required flags and optional seed-field plumbing.
6. `src/prd03/seed.ts` — data version bump.
7. `src/prd03/calendar/contextCheck.ts` — extended existing checks.
8. `AGENTS.md` — one architecture rule for projection and preservation of legacy Home/Aspen semantics.
9. `roadmap.md` — work tracking.
10. `my-calendar-projection-report.md` — this report.
- Project memory `mem://calendar-context` was updated with the requested lasting behavioral boundaries.
- The earlier, separately approved mini-calendar header change is documented in `mini-calendar-header-report.md`; no further Home edits were made for this amendment.

## Tests and verification
- Extended only `contextCheck.ts`, from 43 to 101 checks: default sources, personal ownership, Going/Maybe series and occurrence answers, declines/no answer/removal, assignments/audience exclusion, all organization contexts and all demo roles, Dallas commitments, cancellation, rescheduling, deduplication, source links, overlays, nonmutation and future adapter registration. Legacy checks were retained rather than rewritten.
- All ten existing suites pass: 454 checks, including the unchanged access check’s 50 assertions, Home’s 37, all event/recurrence/capacity/management suites and the 101 context checks.
- Browser verification in a fresh isolated prototype session: as Agent, RSVP Going to Austin Sales Meeting and brokerage-wide Fall Agent Mixer; both plus personal events remain after Dallas selection and Broker/Admin/Agent switching.
- Verified required meeting entries without adding RSVP responses, default-off overlays, tentative invitation outline, Dallas overlay and conditional context line, owning-unit label in original-record drawer.
- As Broker, cancelled Sales Meeting: hidden with Show cancelled off and visibly struck through with it on. Rescheduled Mortgage Partner Lunch to 6–7 PM, confirmed the new time in original details, then changed RSVP to Can’t go and confirmed removal from My Calendar with overlay off. No page errors.
- Browser-only flow script is under `/tmp/browser/personal-schedule/`, not added to the project. No new scratch/check scripts were added to the project.
- Latest preview build succeeded; all content routes already have app-specific title, description, Open Graph and Twitter card metadata and were preserved.

## Conflicts intentionally preserved
- A required audience assignment remains scheduled even if its RSVP is declined/removed: the assigned adapter is independent of RSVP, as required. Decline/removal drops an optional RSVP commitment.
- Existing RSVP removal semantics, notification/host behavior, role-based event actions, source cancellation and recurrence mechanisms were not changed.
- Home/Aspen retain their prior schedule semantics, including unanswered invitations. Discovery, Manage, bell, navigation, dropdown and client switcher were not changed for this amendment.
- The required attendance flag is not exposed as a form control. Existing edits/reschedules preserve the flag through original-record updates.