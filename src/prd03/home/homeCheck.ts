import { manageSentTask, runQueueAction, sendTask } from "../tasks/actions";
import { managePoll, syncPollClosures } from "../tasks/pollActions";
import { actionableTasks, homeTaskSections, taskWeekFacts } from "../tasks/attention";
import { seedTasks } from "../tasks/seed";
import { buildActor } from "../seed";
import { addNotification, getPrd03Data } from "../store";
import { getTasksData, updateTasks, readTasks } from "../tasks/store";
import { markTaskViewed, submitTaskResponse } from "../tasks/actions";
import { tasksForView, filterTasks, taskPageSearch } from "../tasks/selectors";
import { getMyCalendarEntries, myCalendarItems, defaultCalendarSources } from "../calendar/projection";
import { applyViewingAs } from "../bridge";
import { seedPrd03 } from "../seed";
import { addDays, atTime, today } from "../dates";
import { startOfWeek } from "../dates";
import { weekSummary } from "../aspen/aspen";
import { seedResources, resourceSeedDescription } from "../resources/seed";
import { readResources, RESOURCES_KEY } from "../resources/store";
import type { CalendarEvent, Notification, Prd03Data } from "../types";
import { resolveRsvp } from "../events/rsvp";
import { markAllRead, markRead, updateData, upsertRsvp } from "../store";
import { setHomeGoing } from "./homeActions";
import { dayLabel, groupNotifications, isGoing, miniCalendarDays, myNotifications, notifKind, unansweredRsvps, unreadCount, upcomingForHome, todayItems } from "./homeFeed";

/** Home ↔ Calendar connection tests. Run: bun src/prd03/home/homeCheck.ts */
export function runHomeCheck() {
  const cases: [string, boolean][] = [];
  const t = (n: string, ok: boolean) => cases.push([n, ok]);
  const now = today();
  const d = seedPrd03();
  const read = () => { let x!: Prd03Data; updateData((s) => (x = s)); return x; };
  const iso = (off: number, h: number) => atTime(addDays(now, off), h).toISOString();
  const mk = (id: string, over: Partial<CalendarEvent>): CalendarEvent => ({ ...d.events.find((e) => e.id === "home-appraisal")!, id, title: id, ...over });

  // Upcoming selection
  const up = upcomingForHome(d, now);
  t("Upcoming shows 5 items", up.length === 5);
  t("Upcoming ordered by start", up.every((x, i) => i === 0 || up[i - 1]!.startAt <= x.startAt));
  t("Upcoming distinct events", new Set(up.map((x) => x.eventId)).size === up.length);
  t("Upcoming excludes personal", up.every((x) => !d.events.find((e) => e.id === x.eventId)!.isPersonal));
  t("Upcoming excludes drafts and cancelled", up.every((x) => d.events.find((e) => e.id === x.eventId)!.status === "published"));
  t("Sales Meeting shows Tomorrow (Sept 3) · 9:00 AM", up.some((x) => x.title === "Sales Meeting" && x.meta.startsWith("Tomorrow (Sept 3) · 9:00 AM")));
  t("Upcoming linked room says Training Room A", up.find(x => x.eventId === "home-contract")?.meta.includes("Training Room A") === true);
  t("Upcoming shows only one-off events", up.every((x) => !d.events.find((e) => e.id === x.eventId)!.recurrence));
  t("Upcoming list is Sales, Contract, CE, Metro tour, Mortgage lunch", up.map((x) => x.eventId).join() === "home-sales,home-contract,home-ce,metro-tour,mortgage-lunch");
  t("CE course meta shows 3 CE Credits", !!up.find((x) => x.eventId === "home-ce")?.meta.endsWith("3 CE Credits"));
  const extra = { ...d, events: [...d.events,
    mk("x-draft", { status: "draft", startAt: iso(0, 12), endAt: iso(0, 13) }),
    mk("x-cancel", { status: "cancelled", startAt: iso(0, 12), endAt: iso(0, 13) }),
    mk("x-dallas", { audience: { unitIds: ["dallas-north"], includeBelow: true }, startAt: iso(0, 12), endAt: iso(0, 13) }),
    mk("x-new", { startAt: iso(0, 10), endAt: iso(0, 11) }),
  ] };
  const up2 = upcomingForHome(extra, now);
  t("Newly published invited event appears first", up2[0]?.eventId === "x-new");
  t("Draft, cancelled and not-invited events never appear", !up2.some((x) => ["x-draft", "x-cancel", "x-dallas"].includes(x.eventId)));

  // Weekday labels derived from the date
  t("Sep 4 2026 is Friday", dayLabel(new Date(2026, 8, 4, 10), now) === "Friday");
  t("Sep 5 2026 is Saturday", dayLabel(new Date(2026, 8, 5, 13), now) === "Saturday");
  t("Sep 3 is Tomorrow (Sept 3)", dayLabel(new Date(2026, 8, 3, 9), now) === "Tomorrow (Sept 3)");
  t("Sep 10 shows a date", dayLabel(new Date(2026, 8, 10, 17), now) === "Sept 10");

  // Mini calendar
  const days = miniCalendarDays(d, 2026, 9);
  t("Mini: Sales Meeting Sep 3 at 9:00 AM (matches card)", !!days["2026-9-3"]?.some((e) => e.name === "Sales Meeting" && e.time === "9:00 AM"));
  t("Mini: mixer on Sep 10 at 5:00 PM", !!days["2026-9-10"]?.some((e) => e.name === "Fall Agent Mixer" && e.time === "5:00 PM"));
  t("Mini: includes personal events", Object.values(days).flat().some((e) => d.events.find((x) => x.id === e.eventId)?.isPersonal));
  t("Mini: no drafts", Object.values(days).flat().every((e) => d.events.find((x) => x.id === e.eventId)?.status !== "draft"));

  // Mixer RSVP shared record (both directions)
  updateData(() => seedPrd03());
  t("Mixer starts not going", !isGoing(read().rsvps, "home-mixer", null));
  setHomeGoing(read(), "home-mixer", null, true);
  t("Home Going → Calendar record Going", resolveRsvp(read().rsvps, "home-mixer", "melissa-davis", null)?.status === "going");
  t("Home Going notifies host", read().notifications.some((n) => n.recipientId === "renata-okafor" && n.type === "event_rsvp"));
  upsertRsvp({ eventId: "home-mixer", occurrenceDate: null, personId: "melissa-davis", status: "maybe" });
  t("Calendar Maybe → Home not going", !isGoing(read().rsvps, "home-mixer", null));
  upsertRsvp({ eventId: "home-mixer", occurrenceDate: null, personId: "melissa-davis", status: "going" });
  t("Calendar Going → Home going", isGoing(read().rsvps, "home-mixer", null));
  setHomeGoing(read(), "home-mixer", null, false);
  t("Home toggle off → no response", !resolveRsvp(read().rsvps, "home-mixer", "melissa-davis", null));

  // Notifications
  const mine = myNotifications(read());
  t("Three seeded notifications for Melissa", myNotifications(d).length === 3);
  t("Newest first", mine.every((n, i) => i === 0 || mine[i - 1]!.createdAt >= n.createdAt));
  const g = groupNotifications(myNotifications(d), now);
  t("Grouped: 1 today, 2 earlier", g.today.length === 1 && g.earlier.length === 2);
  t("Seeded unread count is 3", unreadCount(myNotifications(d)) === 3);
  t("Icon kinds by type", notifKind("event_published") === "new" && notifKind("event_changed") === "updated" && notifKind("event_cancelled") === "cancelled" && notifKind("event_rsvp_reminder") === "reminder" && notifKind("event_rsvp") === "rsvp");
  markRead("ntf-seed-townhall");
  t("Mark one read lowers unread", unreadCount(myNotifications(read())) === 2);
  markAllRead("melissa-davis");
  t("Mark all read clears unread", unreadCount(myNotifications(read())) === 0);
  const other: Notification = { id: "z", recipientId: "dana-whitfield", type: "event_published", title: "", body: "", link: "", createdAt: now.toISOString(), readAt: null };
  t("Others' notifications excluded", !myNotifications({ notifications: [other] }).length);

  // Nav dot
  updateData(() => seedPrd03());
  const open = unansweredRsvps(read(), now);
  t("Dot: unanswered required RSVP exists at start", open.length > 0 && open.every((e) => e.rsvpRequired));
  open.forEach((e) => upsertRsvp({ eventId: e.id, occurrenceDate: null, personId: "melissa-davis", status: "declined" }));
  t("Dot: clears after answering", unansweredRsvps(read(), now).length === 0);
  const past = open[0] ? { ...read(), events: read().events.map((e) => (e.id === open[0]!.id ? { ...e, rsvpDeadline: iso(-1, 9) } : e)), rsvps: [] } : read();
  t("Dot: passed deadline doesn't count", !open[0] || !unansweredRsvps(past, now).some((e) => e.id === open[0]!.id));

  // Unified task connections: pure data rules, plus persisted notification effects.
  const tasks = seedTasks(), actor = buildActor(d, "melissa-davis");
  const resources = seedResources();
  const commitments = { ...resources, reservations: [...resources.reservations,
    { id: "today-mine", resourceId: "ac-training", start: iso(0, 10), end: iso(0, 11), bookedByPersonId: actor.person.id, status: "confirmed" as const },
    { id: "today-beneficiary", resourceId: "ac-lounge", start: iso(0, 12), end: iso(0, 13), bookedByPersonId: "dana-whitfield", onBehalfOfPersonId: actor.person.id, status: "confirmed" as const },
    { id: "today-cancelled", resourceId: "ac-main", start: iso(0, 15), end: iso(0, 16), bookedByPersonId: actor.person.id, status: "cancelled" as const }],
    shifts: [...resources.shifts, { resourceId: "ac-floor", start: iso(0, 9), end: iso(0, 10), headcount: 2, assignedPersonIds: [actor.person.id] }] };
  const todayRows = todayItems(actor.person, d, tasks, commitments, false, now);
  t("Today confirmed reservation time and resource name", todayRows.some(r => r.key === "reservation:today-mine" && r.title === "Training Room A, 10:00 AM"));
  t("Today assigned shift time and name", todayRows.some(r => r.title === "Floor Time shift, 9:00 AM"));
  t("Today includes beneficiary reservation", todayRows.some(r => r.key === "reservation:today-beneficiary"));
  t("Today excludes cancelled and other people's reservations", !todayRows.some(r => ["reservation:today-cancelled", "reservation:resource-booking-1"].includes(r.key)));
  t("Today retains task items", todayRows.filter(r => r.taskId).map(r => r.taskId).sort().join() === "received-today,transaction-0");
  t("Today items ordered by time", todayRows.every((r,i) => i === 0 || (todayRows[i-1]?.startAt ?? "") <= r.startAt));
  t("Today resource detail links", todayRows.filter(r => r.entry).every(r => r.entry?.link.to === "/calendar/resources/$resourceId"));
  t("Today demo empty", todayItems(actor.person, d, tasks, commitments, true, now).length === 0);
  t("Today genuine empty", todayItems(actor.person, d, { ...tasks, tasks: [], assignments: [] }, { ...resources, reservations: [], shifts: [] }, false, now).length === 0);
  const freeText = { ...d, events: d.events.map(e => {
    if (e.id !== "home-contract") return e;
    const { resourceId, ...location } = e.location;
    return { ...e, location: { ...location, roomName: "Original custom room" } };
  }) };
  t("Upcoming free-text location preserved", upcomingForHome(freeText, now).find(r => r.eventId === "home-contract")?.meta.includes("Original custom room") === true);
  t("Pop-up linked resource name", Object.values(miniCalendarDays(d, 2026, 9)).flat().find(r => r.eventId === "home-contract")?.location.includes("Training Room A") === true);
  t("Pop-up free-text location preserved", Object.values(miniCalendarDays(freeText, 2026, 9)).flat().find(r => r.eventId === "home-contract")?.location.includes("Original custom room") === true);
  const monthRange = { start: new Date(2026, 7, 25), end: new Date(2026, 9, 8) };
  const personalEntries = getMyCalendarEntries(actor.person, monthRange, { data: d, resources: commitments, tasks });
  for (const role of ["Agent", "Broker", "Admin"] as const) {
    const viewing = applyViewingAs(actor, role);
    t(`Today independent of ${role}`, JSON.stringify(todayItems(viewing.person, d, tasks, commitments, false, now)) === JSON.stringify(todayRows));
    for (const context of d.org.units.map(u => u.id)) {
      const listing = Object.values(miniCalendarDays(d, 2026, 9, context, viewing, commitments, tasks)).flat();
      const expected = myCalendarItems(actor.person, d, { calendars: ["brokerage", "office_meeting", "training", "compliance", "social", "personal"], office: "all", includeBelow: false, showCancelled: false, q: "" }, monthRange, context, viewing, [...defaultCalendarSources(), "context"], now, commitments, tasks);
      t(`Mini exact projection plus overlay ${role}/${context}`, listing.map(r => `${r.eventId}:${r.occurrenceDate}`).sort().join() === expected.map(r => `${r.event.id}:${r.occ.occurrenceDate}`).sort().join());
      t(`Mini no duplicates ${role}/${context}`, listing.length === new Set(listing.map(r => `${r.eventId}:${r.occurrenceDate}`)).size);
      t(`Mini retains commitments ${role}/${context}`, personalEntries.every(entry => listing.some(r => r.eventId === entry.event.id && r.occurrenceDate === entry.occurrenceDate)));
    }
    const week = weekSummary(viewing, d, now, "dallas-north", commitments);
    const projectedWeek = getMyCalendarEntries(actor.person, { start: startOfWeek(now), end: addDays(startOfWeek(now), 7) }, { data: d, resources: commitments });
    t(`Aspen week matches projection ${role}`, week.total === projectedWeek.length && week.byCategory.reduce((sum,c) => sum + c.count, 0) === projectedWeek.length);
    t(`Aspen week independent of context ${role}`, JSON.stringify(week) === JSON.stringify(weekSummary(viewing, d, now, "austin-central", commitments)));
  }
  const legacy = { ...resources, version: 6, resources: resources.resources.map(r => ({ ...r, description: r.id === "ac-main" ? "Manager's custom wording" : r.id === "ac-lounge" ? "collaboration lounge at austin central." : resourceSeedDescription(r.name, r.ownerUnitId, true) })) };
  let saved = JSON.stringify(legacy);
  const migratedDescriptions = readResources({ getItem: () => saved, setItem: (_key, value) => { saved = value; }, removeItem: () => {} });
  t("Descriptions v6 to v7", migratedDescriptions.version === 7);
  t("Descriptions capitalize original Floor Time text", migratedDescriptions.resources.find(r => r.id === "ac-floor")?.description === "Floor Time at Austin Central.");
  t("Descriptions preserve manager edits", migratedDescriptions.resources.find(r => r.id === "ac-main")?.description === "Manager's custom wording");
  t("Descriptions preserve non-exact seed text", migratedDescriptions.resources.find(r => r.id === "ac-lounge")?.description === "collaboration lounge at austin central.");
  t("Descriptions preserve all non-description data", JSON.stringify(migratedDescriptions.resources.map(({ description, ...rest }) => rest)) === JSON.stringify(legacy.resources.map(({ description, ...rest }) => rest)) && JSON.stringify(migratedDescriptions.reservations) === JSON.stringify(legacy.reservations) && JSON.stringify(migratedDescriptions.shifts) === JSON.stringify(legacy.shifts));
  t("Descriptions migration idempotent", JSON.stringify(readResources({ getItem: () => saved, setItem: () => { throw Error("Unexpected rewrite"); }, removeItem: () => {} })) === JSON.stringify(migratedDescriptions));
  const feed = actionableTasks(actor.person, d, tasks, now);
  const sections = homeTaskSections(actor.person, d, tasks, false, now);
  t("Tasks attention: assigned overdue qualifies", feed.some(i => i.taskId === "received-overdue" && i.reason === "overdue"));
  t("Tasks attention: changes requested qualifies", feed.some(i => i.taskId === "received-changes" && i.reason === "changes"));
  t("Tasks attention: sender pending review qualifies", feed.some(i => i.taskId === "sent-review" && i.reason === "review"));
  t("Tasks attention: new unviewed qualifies", feed.some(i => i.taskId === "received-new" && i.reason === "new"));
  t("Tasks attention: calendar-day three-day poll qualifies", feed.some(i => i.taskId === "poll-received" && i.reason === "poll"));
  t("Tasks attention: urgency order", feed.slice(0, 5).map(i => i.reason).join() === "overdue,overdue,changes,review,poll");
  t("Tasks Home cap is five", sections.attention.length === 5 && JSON.stringify(sections.attention) === JSON.stringify(feed.slice(0, 5)));
  t("Tasks Home count includes overflow", sections.attentionCount === feed.length && feed.length > 5);
  t("Tasks Home Today real tasks", sections.dueToday.map(r => r.task.id).sort().join() === "received-today,transaction-0");
  t("Tasks attention: grouped Office Management", feed.filter(i => i.id === "queue:office-management").length === 1 && feed.find(i => i.id === "queue:office-management")?.title === "1 unassigned in Office Management");
  t("Tasks attention: unowned private queue excluded", !feed.some(i => i.id === "queue:compliance"));
  t("Tasks attention: completed closed recalled excluded", !feed.some(i => ["received-completed", "sent-completed", "sent-closed", "sent-recalled", "poll-closed"].includes(i.taskId)));
  t("Tasks attention: links identify original task", feed.every(i => i.href === `/tasks/${i.taskId}`));
  t("Tasks Home demo empty", homeTaskSections(actor.person, d, tasks, true).attention.length === 0 && homeTaskSections(actor.person, d, tasks, true).dueToday.length === 0);
  t("Tasks Home unavailable fallback", JSON.stringify(homeTaskSections(actor.person, d, null)) === JSON.stringify(sections));
  const emptyTasks = { ...tasks, tasks: [], assignments: [] };
  t("Tasks Home genuinely empty", homeTaskSections(actor.person, d, emptyTasks).attentionCount === 0);
  const viewed = { ...tasks, assignments: tasks.assignments.map(a => a.taskId === "received-today" ? { ...a, lastViewedAt: now.toISOString() } : a) };
  t("Tasks attention: viewed due-today reason", actionableTasks(actor.person, d, viewed).find(i => i.taskId === "received-today")?.reason === "today");
  const overridden = { ...tasks, assignments: tasks.assignments.map(a => a.taskId === "department-1" ? { ...a, dueAt: iso(0, 17) } : a) };
  t("Tasks Today includes claimed queue at assignment deadline", homeTaskSections(actor.person, d, overridden).dueToday.some(r => r.task.id === "department-1"));
  const changedDeadline = { ...tasks, tasks: tasks.tasks.map(task => task.id === "poll-received" ? { ...task, dueAt: iso(2, 17) } : task) };
  t("Tasks poll closes in two days reason", actionableTasks(actor.person, d, changedDeadline).find(i => i.taskId === "poll-received")?.reasonLabel === "Poll closes in 2 days");
  const farPoll = { ...tasks, tasks: tasks.tasks.map(task => task.id === "poll-received" ? { ...task, dueAt: iso(4, 17) } : task), assignments: tasks.assignments.map(a => a.taskId === "poll-received" ? { ...a, lastViewedAt: now.toISOString() } : a) };
  t("Tasks poll beyond three days not attention", !actionableTasks(actor.person, d, farPoll).some(i => i.taskId === "poll-received"));
  const reviewDone = { ...tasks, assignments: tasks.assignments.map(a => a.taskId === "sent-review" ? { ...a, state: "completed" as const, reviewState: "approved" as const } : a) };
  t("Tasks approved review disappears", !actionableTasks(actor.person, d, reviewDone).some(i => i.taskId === "sent-review"));
  const search = taskPageSearch(sections.search);
  t("Tasks Home View all retains summary filter", search.summary === "attention" && search.status === "all");
  const matches = filterTasks(tasksForView(tasks, actor, d.people, { ...search, view: "my" }), search, actor);
  t("Tasks Home View all includes sender reviews and grouped queues", feed.every(i => i.taskIds.every(id => matches.some(r => r.task.id === id))));
  t("Tasks Home View all excludes irrelevant tasks", !matches.some(r => r.task.id === "sent-multi" || r.task.id === "private-dallas"));
  for (const status of ["completed", "closed", "recalled"] as const) {
    const next = { ...tasks, tasks: tasks.tasks.map(task => task.id === "received-today" ? { ...task, status } : task) };
    t(`Tasks ${status} disappears from Home immediately`, !homeTaskSections(actor.person, d, next).attention.some(i => i.taskId === "received-today") && !homeTaskSections(actor.person, d, next).dueToday.some(i => i.task.id === "received-today"));
  }
  const range = { start: addDays(now, -30), end: addDays(now, 30) };
  const entries = (source = tasks) => getMyCalendarEntries(actor.person, range, { data: d, tasks: source, sources: ["tasks"] });
  const taskEntries = entries();
  t("Tasks calendar source default off", !defaultCalendarSources().includes("tasks") && !getMyCalendarEntries(actor.person, range, { data: d, tasks }).some(e => e.sourceType === "task"));
  t("Tasks calendar includes personal with deadline", taskEntries.some(e => e.sourceId === "personal-due"));
  t("Tasks calendar includes assigned and claimed queue", taskEntries.some(e => e.sourceId === "department-1") && taskEntries.some(e => e.sourceId === "department-4"));
  t("Tasks calendar excludes no due date", !taskEntries.some(e => e.sourceId === "personal-available"));
  t("Tasks calendar excludes unassigned queues", !taskEntries.some(e => e.sourceId === "department-0"));
  t("Tasks calendar excludes sender-only review", !taskEntries.some(e => e.sourceId === "sent-review"));
  t("Tasks calendar reason task due", taskEntries.find(e => e.sourceId === "received-today")?.reason === "Task due");
  t("Tasks calendar reason poll closes", taskEntries.find(e => e.sourceId === "poll-received")?.reason === "Poll closes");
  t("Tasks calendar overdue style on original due date", taskEntries.find(e => e.sourceId === "received-overdue")?.overdue === true && taskEntries.find(e => e.sourceId === "received-overdue")?.startAt === tasks.tasks.find(task => task.id === "received-overdue")?.dueAt);
  t("Tasks calendar sender origin", taskEntries.find(e => e.sourceId === "received-new")?.originLabel === "Dana Whitfield");
  t("Tasks calendar department origin", taskEntries.find(e => e.sourceId === "department-1")?.originLabel === "Office Management");
  t("Tasks calendar dedupe", taskEntries.length === new Set(taskEntries.map(e => e.sourceId)).size);
  t("Tasks calendar original links", taskEntries.every(e => e.link.to === "/tasks/$taskId" && e.link.params.taskId === e.sourceId));
  const answered = { ...tasks, assignments: tasks.assignments.map(a => a.taskId === "poll-received" ? { ...a, state: "completed" as const, response: "Contracts" } : a) };
  t("Tasks answered poll disappears", !entries(answered).some(e => e.sourceId === "poll-received"));
  t("Tasks calendar due change propagates", entries(changedDeadline).find(e => e.sourceId === "poll-received")?.startAt === iso(2, 17));
  for (const status of ["completed", "closed", "recalled"] as const) t(`Tasks calendar ${status} excluded`, !entries({ ...tasks, tasks: tasks.tasks.map(task => task.id === "received-new" ? { ...task, status } : task) }).some(e => e.sourceId === "received-new"));
  const before = JSON.stringify(tasks);
  const facts = taskWeekFacts(actor.person, d, tasks, now);
  t("Aspen task facts concrete counts", facts.due === 8 && facts.overdue === 2 && facts.changes === 1 && facts.polls === 1 && facts.reviews === 1);
  t("Aspen empty task facts", Object.values(taskWeekFacts(actor.person, d, emptyTasks)).every(n => n === 0));
  t("Tasks summary reads do not mutate records", JSON.stringify(tasks) === before);
  const filters = { calendars: ["personal" as const], office: "all", includeBelow: false, showCancelled: false, q: "" };
  const reference = JSON.stringify(myCalendarItems(actor.person, d, filters, range, "austin-central", actor, ["tasks"], now, undefined, tasks));
  for (const role of ["Agent", "Broker", "Admin"] as const) {
    const viewing = applyViewingAs(actor, role);
    t(`Tasks calendar independent of ${role} and Dallas`, JSON.stringify(myCalendarItems(actor.person, d, filters, range, "dallas-north", viewing, ["tasks"], now, undefined, tasks)) === reference);
    t(`Tasks Home independent of ${role}`, JSON.stringify(homeTaskSections(viewing.person, d, tasks)) === JSON.stringify(sections));
  }
  const brokenPort = { getItem: () => { throw Error("Unavailable"); }, setItem: () => { throw Error("Unavailable"); }, removeItem: () => {} };
  t("Tasks unavailable storage supplies fallback", readTasks(brokenPort).tasks.length === tasks.tasks.length);
  const grouped = { ...tasks, tasks: [...tasks.tasks, ...tasks.tasks.filter(task => task.id === "department-0").map(task => ({ ...task, id: "second-unassigned" }))], assignments: [...tasks.assignments, ...tasks.assignments.filter(a => a.taskId === "department-0").map(a => ({ ...a, id: "second-unassigned-a", taskId: "second-unassigned" }))] };
  t("Tasks multiple unassigned collapse into one grouped item", actionableTasks(actor.person, d, grouped).find(i => i.id === "queue:office-management")?.title === "2 unassigned in Office Management" && actionableTasks(actor.person, d, grouped).filter(i => i.id === "queue:office-management").length === 1);
  const dana = buildActor(d, "dana-whitfield");
  t("Tasks department manager sees grouped queue", actionableTasks(dana.person, d, tasks).some(i => i.id === "queue:office-management"));
  const tomorrowPoll = { ...changedDeadline, tasks: changedDeadline.tasks.map(task => task.id === "poll-received" ? { ...task, dueAt: iso(1, 17) } : task) };
  t("Tasks tomorrow poll qualifies", actionableTasks(actor.person, d, tomorrowPoll).find(i => i.taskId === "poll-received")?.reason === "poll");
  const pendingResponse = { ...tasks, assignments: tasks.assignments.map(a => a.taskId === "received-changes" ? { ...a, state: "responded" as const, reviewState: "pending" as const } : a) };
  t("Tasks submitted review-pending assignment isn't actionable for recipient", !actionableTasks(actor.person, d, pendingResponse).some(i => i.taskId === "received-changes"));
  t("Tasks submitted review-pending assignment stays on Calendar until completed", entries(pendingResponse).some(e => e.sourceId === "received-changes"));
  const savedTasks = getTasksData(), savedData = getPrd03Data();
  try {
    updateTasks(() => tasks); updateData(() => d);
    const note = { recipientId: actor.person.id, type: "task_changes", title: "Changes", body: "", link: "/tasks/received-changes" };
    addNotification(note, "same-action"); addNotification(note, "same-action");
    t("Task event at most one notification per person", getPrd03Data().notifications.filter(n => n.link === note.link).length === 1);
    addNotification({ ...note, type: "task_due" }, "different-action");
    addNotification({ ...note, recipientId: "dana-whitfield" }, "same-action");
    addNotification({ ...note, type: "event_reminder" }, "info");
    const prior = JSON.stringify(getTasksData());
    t("Informational alerts never create tasks", prior === JSON.stringify(tasks));
    markTaskViewed("received-changes", actor, d.people);
    t("Opening previously viewed task clears all own task alerts", getPrd03Data().notifications.filter(n => n.recipientId === actor.person.id && n.type.startsWith("task_") && n.link === note.link).every(n => Boolean(n.readAt)));
    t("Opening task preserves sibling unread", getPrd03Data().notifications.some(n => n.recipientId === "dana-whitfield" && n.link === note.link && !n.readAt));
    t("Opening task preserves informational unread", getPrd03Data().notifications.some(n => n.type === "event_reminder" && !n.readAt));
    t("Opening task doesn't create overdue alerts", getPrd03Data().notifications.length === d.notifications.length + 4);
    addNotification({ ...note, link: "/tasks/private-dallas" }, "private");
    markTaskViewed("private-dallas", actor, d.people);
    t("Denied task doesn't clear notifications", getPrd03Data().notifications.some(n => n.link === "/tasks/private-dallas" && !n.readAt));
    updateTasks(() => tasks); updateData(() => d);
    submitTaskResponse("received-overdue", actor, d.people, true);
    const count = getPrd03Data().notifications.length;
    submitTaskResponse("received-overdue", actor, d.people, true);
    t("Repeated response no duplicate notification", getPrd03Data().notifications.length === count);
    t("Response notification links to task", getPrd03Data().notifications.some(n => n.type.startsWith("task_") && n.link === "/tasks/received-overdue"));
    t("Completion propagates into Home", !homeTaskSections(actor.person, d, getTasksData()).attention.some(i => i.taskId === "received-overdue"));
    const verifyEvent = (name: string, action: () => unknown) => {
      const before = getPrd03Data().notifications.length;
      action();
      const created = getPrd03Data().notifications.slice(0, getPrd03Data().notifications.length - before);
      t(`Notifications ${name} link to tasks`, created.length > 0 && created.every(n => n.link.startsWith("/tasks/")));
      t(`Notifications ${name} at most once per person`, created.length === new Set(created.map(n => `${n.recipientId}:${n.type}:${n.link}`)).size);
    };
    updateTasks(() => tasks); updateData(() => d);
    verifyEvent("review decision", () => manageSentTask("sent-review", actor, d.people, { type: "changes", ids: ["sent-review-a0"], note: "Please include the final section." }));
    verifyEvent("due-date change", () => manageSentTask("sent-multi", actor, d.people, { type: "due", dueMode: "date", dueAt: iso(5, 17) }));
    verifyEvent("close", () => manageSentTask("sent-multi", actor, d.people, { type: "close" }));
    updateTasks(() => tasks);
    updateTasks(() => ({ ...tasks, assignments: tasks.assignments.map(a => a.taskId === "sent-multi" ? { ...a, response: null, respondedAt: null, state: "new" as const } : a) }));
    verifyEvent("recall", () => manageSentTask("sent-multi", actor, d.people, { type: "recall" }));
    updateTasks(() => tasks);
    verifyEvent("queue claim", () => runQueueAction("department-0", actor, d.people, { type: "claim" }));
    updateTasks(() => tasks);
    verifyEvent("poll close", () => managePoll("poll-sent", actor, d.people, { type: "close" }));
    const expired = { ...tasks, tasks: tasks.tasks.map(task => task.id === "poll-sent" ? { ...task, dueAt: iso(-1, 17) } : task) };
    updateTasks(() => expired);
    verifyEvent("poll deadline", () => syncPollClosures());
    const closedCount = getPrd03Data().notifications.length;
    syncPollClosures();
    t("Notifications repeated deadline sync no duplicates", getPrd03Data().notifications.length === closedCount);

  } finally { updateTasks(() => savedTasks); updateData(() => savedData); }

  const failed = cases.filter(([, ok]) => !ok).map(([n]) => n);
  return { total: cases.length, failed };
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("homeCheck.ts")) {
  const r = runHomeCheck();
  console.log(JSON.stringify(r, null, 2));
  if (r.failed.length) process.exit(1);
}
