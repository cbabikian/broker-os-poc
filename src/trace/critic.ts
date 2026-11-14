/**
 * Findings from the independent AI critic, mapped to the features they concern.
 * C1-C15: Oct 29 critic of the onboarding branch. K1-K16: Oct 31 critic of this second pass. N1-N24: Nov 2 critic of
 * phase 3. Q1-Q19: Nov 6 critic of phase 4a (fresh subagent on the 4a diff and source snapshot, no evidence files).
 * P1-P16: Nov 7 pre-build critic of the lab 4a-exploratory PLAN (applied in the design, not listed here).
 * X1-X17: Nov 7 critic of the lab 4a-exploratory build (fresh subagent on the diff, no evidence files).
 * state: fixed (addressed and re-checked), open (still true), accepted (known limit, labelled in the UI).
 */
export interface CriticFinding {
  id: string;
  sev: "blocker" | "major" | "minor";
  text: string;
  state: "fixed" | "open" | "accepted";
}

export const CRITIC_RUNS = [
  {
    date: "2026-11-14",
    scope: "Run 9 (answers to the run 8 buyer test), plan P1–P16, build X1–X11, product-marketing critic M1–M22, buyer panel of ten seats",
    file: "products/broker-os/poc-v9/critic-2026-11-14-lab-9.md",
  },
  {
    date: "2026-11-13",
    scope: "Run 8 (story v2, draft positioning), plan P1–P16, build X1–X16, product-marketing critic (repeat test) and a buyer test",
    file: "products/broker-os/poc-v8/critic-2026-11-13-lab-8.md",
  },
  {
    date: "2026-11-11",
    scope: "Phase 7 (story), plan P1–P18, build X1–X13, re-check N1–N4, product-marketing critic (repeat test passed)",
    file: "products/broker-os/poc-v7/critic-2026-11-11-lab-7.md",
  },
  {
    date: "2026-11-11",
    scope: "Phase 6 (access), plan P1–P20 and build X1–X19, N1–N5",
    file: "products/broker-os/poc-v6/critic-2026-11-11-lab-6.md",
  },
  {
    date: "2026-10-29",
    scope: "Agent onboarding branch",
    file: "products/broker-os/agent-onboarding/critic-2026-10-29.md",
  },
  {
    date: "2026-10-31",
    scope: "Second pass, pre-fix snapshot",
    file: "products/broker-os/poc-v2/critic-2026-10-31.md",
  },
  {
    date: "2026-10-31",
    scope: "Phase 2, pre-fix snapshot",
    file: "products/broker-os/poc-v2/critic-2026-10-31-phase2.md",
  },
  {
    date: "2026-11-02",
    scope: "Third pass, pre-fix snapshot",
    file: "products/broker-os/poc-v3/critic-2026-11-02.md",
  },
  {
    date: "2026-11-06",
    scope: "Phase 4a, pre-fix snapshot (6c8372e)",
    file: "products/broker-os/poc-v4/critic-2026-11-06-4a.md",
  },
  {
    date: "2026-11-07",
    scope: "Lab run 4a-exploratory: plan (P1–P16) and build (X1–X17), pre-fix snapshot (ea8bdcf)",
    file: "products/broker-os/poc-v4/critic-2026-11-07-lab-4a-exploratory.md",
  },
  {
    date: "2026-11-06",
    scope: "Phase 4b, pre-fix snapshot (d735720)",
    file: "products/broker-os/poc-v4/critic-2026-11-06-4b.md",
  },
  {
    date: "2026-11-09",
    scope: "Lab run 4c: plan (P1–P18, before building) and build (X1–X18, pre-fix snapshot 3f14544)",
    file: "products/broker-os/poc-v4/critic-2026-11-09-lab-4c.md",
  },
  {
    date: "2026-11-09",
    scope: "Phase 5 (onboarding): plan (P1–P18, before building) and build (X1–X20, pre-fix snapshot 18f7c1d)",
    file: "products/broker-os/poc-v5/critic-2026-11-09-phase-5.md",
  },
];

const f = (
  id: string,
  sev: CriticFinding["sev"],
  state: CriticFinding["state"],
  text: string,
): CriticFinding => ({ id, sev, state, text });

export const CRITIC_BY_FEATURE: Record<string, CriticFinding[]> = {
  // ---- Run 9 (answers to the run 8 buyer test), 2026-11-14: plan critic P1–P16 (before code), build critic X1–X11, product-marketing critic M1–M22
  "ledger-split-cap-correction": [
    f("P2", "blocker", "fixed", "Plan: a typed corrected share has no plan to be bounded by. A split correction takes the correct plan and the system computes the share; a cap correction takes the corrected cap paid before the deal."),
    f("P4", "blocker", "fixed", "Plan: a cap-ledger adjustment needs the original approval's date, or a January correction to a December deal lands in the wrong cap year. Adjustments carry effective and recorded dates; tested across a year end."),
    f("P5", "blocker", "fixed", "Plan: say what happens to money already paid. Every split or cap correction shows the difference against the amount first approved; collecting from or paying the agent is Not built and says so."),
    f("P6", "blocker", "fixed", "Plan: the paid agent could correct their own split. Nobody may approve or correct their own payout; build critic X4 extended it to the actions that clear blocks before approval."),
    f("X1", "major", "fixed", "After an earlier correction pushed the year past the cap, a later deal could only be cleared by recording a false cap position, which hid the over-cap total. The true figure is accepted and the excess stays visible."),
    f("X2", "major", "fixed", "Correcting to or from a plan with a different transaction fee left the other plan's fee on the entry. Refused, with Not built, in both directions."),
    f("M3", "blocker", "accepted", "Marketing: the one-deal walk shows a payout approved with the wrong cap, the failure the Pay pillar promises to remove. The step now says the cause was cap history missing from before the brokerage moved to Broker OS. Whether cap corrections belong in the flagship walk is left for Dan."),
    f("M8", "major", "open", "Marketing: the one-deal walk is ten steps with two corrections and six dollar figures, closer to an accounting tutorial than one clean story."),
  ],
  "request-from-file": [
    f("P11", "major", "fixed", "Plan: labelling the old typed figures 'older flow' kept the contradiction. The AI comparisons were rebuilt as file against documents and plan; no payout request has an editable price, percentage or plan (tested)."),
    f("B1", "major", "accepted", "The recorded AI outputs were reworded by hand to match (21 of 23 runs, marked editedAfterRun, with the script). They are no longer verbatim model output until someone re-runs the models."),
  ],
  "review-release-roles": [
    f("P12", "major", "fixed", "Plan: 'Approved by' would be read as releasing the money. Every payout card says approval records the payout in the simulated ledger and that releasing payment is Not built."),
    f("X3", "major", "fixed", "An assistant, a coordinator from another office and compliance reviewers could see ledger entries and correction reasons. Agents see their own; staff see an office's entries only if they approve its payouts or are a broker covering it. X11: the cap ledger page follows the same rule."),
    f("X4", "major", "fixed", "The own-payout rule stopped at the final approval. The paid agent can no longer draft the statement, clear a flag or decide a check on their own payout."),
  ],
  "walk-rules-measure": [
    f("P14", "major", "fixed", "Plan: an approval that always succeeds proves nothing. The step runs the real submit and review actions, and a test shows the same approval refused when a required, non-exemptible item is missing."),
    f("M9", "major", "fixed", "Marketing: the walk's title described the 48-hour rule that had moved out, and 'nothing is sent back' proved completeness, not correctness. Retitled; the note says which returns it removes."),
  ],
  "walk-people-recut": [
    f("M10", "major", "open", "Marketing: the walk ends on a list, not on a working agent; the commission plan is not carried by the invitation, so 'one invitation' is still not quite true."),
  ],
  "status-vocabulary": [
    f("X5", "major", "fixed", "Three claims said In this prototype for things the prototype does not do (a live listing feed, the form joined to the file, an existing customer's products joining). They are Planned. X6: pain lines whose step uses stand-in data now show the flag."),
    f("M1", "blocker", "open", "Marketing: the sentence that defines the product names forms, signing and trust accounting, none of which the prototype shows. The sentence is the draft's and was left for Dan."),
    f("M4", "blocker", "open", "Marketing: the page does not know whether its reader is a prospect or an internal reviewer (draft banner, 'product owners have not confirmed', six rows not checked)."),
    f("M5", "blocker", "open", "Marketing: there is no ask. The critic's suggestion is a design-partner invitation. Left for Dan."),
    f("M12", "major", "open", "Marketing: the status table serves an internal reviewer; a buyer needs three lines and a link. 'None are joined' also undersells what Workspace alone already does."),
    f("M14", "major", "fixed", "Walk notes said 'in development' where the page says Planned. One vocabulary now; other status words remain in the table's own column (Not checked, Not available today, Named only)."),
  ],
  "payout-screens-consistent": [
    f("P10", "major", "fixed", "Plan: the rounding fix could leave frozen postings a dollar out. Cards render from the standing entry and every seeded deal foots to the cent (tested)."),
    f("X7", "minor", "fixed", "With cap tracking off, the AI cap line said a capped plan had no cap. X8: the line no longer prints a person's name beside documents that name someone else."),
    f("X9", "minor", "fixed", "Four tests did not test what their names said (a replay branch never taken, a snapshot compared with itself, a capped branch never run). Rewritten."),
  ],
  // ---- Run 8 (story v2), 2026-11-13: plan critic P1–P16 (before code), build critic X1–X16, product-marketing critic M1–M23, buyer test B
  "ledger-posting": [
    f("P1", "blocker", "fixed", "Plan: a posted entry must be frozen when it is posted, or a later change to the deal or plan rewrites history. The posting is a snapshot; tested."),
    f("X1", "major", "fixed", "Entries are cents but were shown in whole dollars, so a $12.50 correction made the net stop matching the lines. Ledger amounts show to the cent, on screen and in history."),
    f("X2", "major", "fixed", "A returned fee had no upper bound. A return can't exceed the fees charged on the entry, and never gives back the brokerage's split."),
    f("X3", "major", "fixed", "The backfill for deals already paid never fires on this seed, and its test was empty. The panel now says deals seeded as paid have no entry; the test builds the case."),
    f("X4", "major", "fixed", "The panel ignored office scope: an office manager saw another office's entry. Staff see entries only for offices they cover; tested with a payout approver from another office (X8)."),
    f("X9", "minor", "fixed", "After a correction the payout card above still shows the approved net while the entry below shows the corrected one."),
    f("X14", "minor", "accepted", "A correction is allowed on a filed deal, on purpose: figures change after the file is closed."),
    f("B1", "major", "fixed", "Buyer test: only fee deductions can be corrected. Split and cap corrections, the ones a payout team needs, are not built and say so."),
    f("B2", "major", "open", "Buyer test: the commission figures are mocked stand-ins for Back Office, so the entry shows a shape, not a calculation a buyer could check."),
  ],
  "walk-form-to-ledger": [
    f("M4", "blocker", "fixed", "The walk said the deal was 'typed once' but nobody is seen typing it: the file is seeded and forms are outside the prototype. It now says nothing was entered again after the agent's file, and that starting the file from the signed form is in development."),
    f("X7", "major", "fixed", "The agent step opened Overview while its note described the history. It opens the History tab; the cap sentence was removed."),
    f("X13", "minor", "open", "The new deal gives the walk's agent a third closing on the same day, while the Pay walk still says two."),
    f("B3", "major", "fixed", "Buyer test: the payout request in earlier phases shows figures 'typed on the request', which a buyer reads as a second entry. Not reconciled with this walk's claim."),
  ],
  "story-v2-page": [
    f("P3", "blocker", "fixed", "Plan: the hero line needs its status next to it, and the page a draft marker. Both shown; tested."),
    f("M1", "blocker", "fixed", "The caveat under the sub-line named two things as in development while the table said nothing is joined. The caveat now covers the whole sub-line. The sub-line itself is Dan's draft and is unchanged."),
    f("M2", "blocker", "fixed", "The footer implied anything not marked In development was available. It now says nothing on the page can be bought as one connected product today."),
    f("X6", "major", "fixed", "'What it is' and the affiliate sub-line were present-tense claims outside the claims file. Both carry an In development label; tested."),
    f("M10", "major", "fixed", "Every walk ended on the same sentence about the lead measure. Each now says how its own measure saves staff time."),
    f("M5", "major", "fixed", "Too many status words (In development, Simulated, Shown, Named, Separate products today, Target). A three-state legend was proposed; not done."),
    f("M7", "major", "open", "The one-deal walk leads the page but is not a pillar, and its promise overlaps Pay's. Left for Dan: it is a positioning choice."),
    f("M12", "major", "open", "The page has no ask (a pilot, a meeting). Left for Dan."),
    f("M13", "major", "open", "No dates on In development; trust accounting is named but never shown; the page does not answer 'why pay to join products I already own'."),
    f("B4", "major", "open", "Buyer test verdict: a second meeting only with a dated commitment for the QuickBooks posting and their own deals run through a real commission engine."),
  ],
  "status-table": [
    f("P2", "blocker", "fixed", "Plan: 'available today' must not read as 'connected'. Three separate columns; the joined column is always In development; tested."),
    f("M3", "blocker", "fixed", "'Broker OS is the work of joining them' hid how much is new. The line above the table now counts the steps that exist today and the ones that are new, from the rows."),
    f("M6", "major", "fixed", "The joined column says In development on every row, and the rows don't match the pillar bullets one for one."),
  ],
  "affiliate-variant": [
    f("M11", "major", "open", "The variant is the same page with one block added, three of its four claims are unbuilt, and 'whatever the brand supplies' can read as an exit kit. Data ownership under a franchise agreement needs legal review before any of it is said outside."),
  ],
  "walk-measures": [
    f("P4", "blocker", "fixed", "Plan: claims pointed at step numbers, which move when a walk is re-cut. Steps have stable ids; tested."),
    f("X5", "major", "fixed", "Two See it links landed on a step that did not show the claim (who has read a notice). The People walk has a step for the sender's list again, and both claims point at it."),
    f("M8", "major", "fixed", "The Rules walk never approves a file, so it does not reach its own measure (files approved first time)."),
    f("M9", "major", "fixed", "The People walk tells three stories (setup, notice, leaving) and enters the new agent twice (invitation, then onboarding)."),
  ],
  // ---------- Phase 7 (lab run 7): build X1–X13, re-check N1–N4 (fresh subagents on the diff, no evidence files) ----------
  "walk-rules": [
    { id: "X1", sev: "blocker", text: "Non-exemptible items could be exempted through the domain actions; refused now unless the rule is exemptible (waivers keep their path).", state: "fixed" },
    { id: "X2", sev: "major", text: "The walk exempted an unrelated disclosure with a land reason; now the brokerage-services notice with a fitting reason.", state: "fixed" },
  ],
  "walk-people": [
    { id: "X3", sev: "major", text: "The setup claim pointed at a mature brokerage; the walk now opens on a brokerage just moved to Broker OS (day-one setup).", state: "fixed" },
    { id: "N1", sev: "minor", text: "Leaving the walk left the demo as a day-one brokerage; exit now restores it.", state: "fixed" },
    { id: "N3", sev: "minor", text: "The walk setup reset the demo twice; it now changes data only.", state: "fixed" },
  ],
  "setup-checklist": [
    { id: "X4", sev: "major", text: "A revoked invitation still counted as Invite people done.", state: "fixed" },
    { id: "X5", sev: "major", text: "The payout target was never read; it now sets where payouts are recorded. N2: the Back Office switch keeps it in step.", state: "fixed" },
    { id: "X4b", sev: "minor", text: "On day one, Offices and Roles read done because the platform supplies them.", state: "accepted" },
  ],
  "walk-pay": [
    { id: "X6", sev: "major", text: "Payouts copy said Broker OS never calculates pay while the walk cuts the split to the cap.", state: "fixed" },
    { id: "X12b", sev: "minor", text: "Posting the second payout first gave the walk's notes the wrong numbers; the step now stops and offers Restore.", state: "fixed" },
  ],
  "start-file-deadline": [{ id: "X7", sev: "major", text: "Flags on Home weren't scoped to the viewer's offices.", state: "fixed" }],
  "referral-production": [
    { id: "X8", sev: "major", text: "The referrer's closing count read as decided; shown as not decided beside the number. The count itself still excludes the referral until Dan decides.", state: "accepted" },
    { id: "X11", sev: "minor", text: "In-house (linked) deals: how volume is credited across the two sides is not decided; copy says so.", state: "accepted" },
  ],
  "cap-default-on": [{ id: "X9", sev: "major", text: "The cap switch lived only in the demo panel with a stale label; now in the broker's policies, checked in the domain.", state: "fixed" }],
  "payouts-rename": [{ id: "X10", sev: "major", text: "Simulated customer documents and recorded AI outputs still say funding (a form title, Texas contract wording, model outputs that are frozen evidence). Product screens don't.", state: "accepted" }],
  "required-details": [
    { id: "X12", sev: "minor", text: "Only the agent could set the property; now whoever works the deal (N4: same rule as working it).", state: "fixed" },
    { id: "X13b", sev: "minor", text: "Required details only apply under Broker OS (Light Transact guides, doesn't block), by design.", state: "accepted" },
  ],
  "corporate-page": [
    { id: "X13", sev: "minor", text: "The claims test checks that each pointer is a real step, not that the step shows the claim; mapping is reviewed by the critics.", state: "accepted" },
  ],
  // ---- Phase 6 (access), plan critic P1–P20 (before code) and build critic X1–X19, re-check N1–N5, 2026-11-11
  "upgrade-broker-os": [
    f("X1", "blocker", "fixed", "A person with no account and a record onboarding made on their email ended up twice. Matched by email in both directions; a write invariant refuses the same person twice in one brokerage (N3)."),
    f("X2", "blocker", "fixed", "Anyone could answer an upgrade conflict, and the answer deleted an account. Only the brokerage's signed-in broker answers; the record is repointed and nothing is deleted."),
    f("X3", "blocker", "fixed", "The upgrade trusted a broker id from the page. It now acts as the signed-in account and refuses anyone who isn't an active broker there. 'Continue as Pat' is a prototype sign-in, labelled."),
    f("X4", "major", "fixed", "After the upgrade the feed still set roles on the new Broker Pro client. Roles never come from the feed on a Pro client (P20)."),
    f("X17", "minor", "fixed", "'Different people' rewrote an email. It now records the pair as different people."),
    f("P12", "blocker", "fixed", "Plan: match on the account only, email-only matches are a question for the broker, the run is atomic and can't run twice."),
  ],
  "role-scope": [
    f("X5", "major", "fixed", "A role edit or the feed could leave no managing broker. Every write keeps one; the feed holds back the last broker's deactivation and logs it."),
    f("X7", "major", "open", "Scope now narrows the list, 'every deal', working a deal and the all-offices panels. Other office-level actions (document review) still follow the base role, not the scope."),
    f("X18", "minor", "fixed", "Renaming a role skipped the name checks."),
    f("P7", "major", "fixed", "Plan: nobody gives a role above their own, a wider scope, or products they don't have."),
  ],
  "person-products": [
    f("X9", "major", "fixed", "Taking Transact from one person changed nothing in the app. Broker OS includes Transact for everyone (D18): it can't be removed, and every role includes it."),
    f("X14", "minor", "fixed", "Seats ignored invited and pending people, so an invitation could go past the licence."),
    f("X15", "minor", "open", "The add-person form still takes the base role and one office; products and secondary offices are set from the Access drawer after."),
    f("P13", "major", "fixed", "Plan: seats hold on every path (product, role edit, invite, reactivate); a refused write changes nothing."),
  ],
  "office-management": [
    f("X6", "major", "fixed", "A departed agent (and their assistant) could still open and work a file left with the office. The record page, worksDealAs and the comment, checklist, listing and AI paths now follow the archive rule."),
    f("N1", "major", "fixed", "An agent who moved back was locked out of their own files. An archive copy lapses while they're back in that office."),
    f("X11", "major", "fixed", "Archive copies couldn't be opened. The agent sees them on Transactions and on the record page; the office's list is on Offices."),
    f("X16", "minor", "fixed", "A move to an office the person already had made archive copies of their own files."),
    f("P1", "blocker", "fixed", "Plan: the Broker Edition rule removes the agent's access to a file left with the office (archive-based), instead of reassigning it."),
    f("P17", "minor", "fixed", "Plan: an office closes only when it has no people and no live files."),
  ],
  "access-source": [
    f("X10", "major", "fixed", "The feed silently re-added an office a person had removed. Removals are recorded and the feed shows it as replacing a person's change."),
    f("N2", "major", "fixed", "Restore and lock dropped offices without the move rule. It now goes through the same move path."),
    f("X13", "major", "fixed", "Any office manager could run the whole feed. Managing broker only."),
    f("P4", "major", "fixed", "Plan: every feed outcome is logged with the person's change it replaced, and can be restored and locked."),
    f("P5", "major", "fixed", "Plan: the feed ending a membership wins over any lock."),
  ],
  "team-delegation": [
    f("X8", "major", "fixed", "An office manager could widen visibility through a team. They change a team only when they manage everyone on it."),
    f("X12", "major", "fixed", "Agents couldn't name or end their own assistants. 'Who can work on your files' is on their account page; admin controls show only to people allowed to use them."),
    f("P9", "major", "fixed", "Plan: an assistant is named by the agent or a broker, never by themselves; either side ends it."),
  ],
  "why-access": [
    f("X19", "minor", "fixed", "Tests that couldn't fail (the list compared with itself; an account count taken after the deletion). Rewritten with hand-written expectations."),
    f("P14", "major", "fixed", "Plan: the personal split is the first rule, and a hand-written access matrix is tested."),
  ],
  // ---- Phase 5 (onboarding), plan critic P1–P18, 2026-11-09 (before any code)
  "invite-landing": [
    f("X7", "major", "fixed", "A copied link (and the Brought over list) showed the admin whether an address has an account. Without the mail token the link asks for a code first and shows one neutral screen; the list reads the same either way."),
    f("X16", "minor", "fixed", "An accept-with-another-account code could be spent by a different account. Bound to the invitation and the account that asked. Code values are counter-derived for the demo only (stated in code)."),
    f("P1", "blocker", "fixed", "An account could be created on an address nobody proved (a copied invitation link). Only the emailed link carries a mail token; a copied link needs a code to the invited address; every account records when its email was verified."),
    f("P7", "major", "fixed", "'Use this account' while signed in as someone else let any signed-in person take an invitation. It now needs a code sent to the invited address, and the record keeps which account accepted."),
    f("P14", "major", "fixed", "Re-send, wrong address and 'already accepted' had no path. Re-send makes a new invitation and the old link says so; one 'ask for a new one' per invitation; accepted → sign in."),
  ],
  "self-signup": [
    f("X8", "major", "fixed", "Create-account and change-email told an unproven caller whether an address was taken. The proof is checked first."),
    f("X19", "minor", "fixed", "Sign-up for an account that can't be opened by an emailed code sent nothing and said little. The screen now says to use the password or organisation sign-in."),
    f("P18", "minor", "fixed", "Entry points revealed whether an address has an account. Sign-up, sign-in by code and recovery answer the same for every address."),
  ],
  "sso-auto-create": [
    f("X1", "blocker", "fixed", "A later provider-vouched session could set the first password and step itself up. Only the session that created the account (an explicit flag, cleared by any new session) or a proven session may."),
    f("X3", "blocker", "fixed", "An already-linked sign-in activated whatever membership matched the asserted email. A linked sign-in now uses only the account's own row or its legacy subject."),
    f("X4", "blocker", "fixed", "After 'this isn't my account' the new mailbox holder inherited the earlier holder's role and persona. The earlier holder's membership follows them to their new address; the new holder gets a fresh default-role row."),
    f("X5", "blocker", "fixed", "Release worked on an unverified assertion and on domains the broker typed in. It needs a verified address; provider domains are not editable from the admin page."),
    f("X6", "major", "fixed", "A released holder with no backup could never sign in again. The old address plus their own password still opens their account, which then asks for a new sign-in email."),
    f("X14", "major", "fixed", "A mailbox the organisation runs could step up a session or open an account with personal deals. Personal deals count as 'more than that organisation'; step-up never accepts a code to a managed mailbox."),
    f("X15", "major", "fixed", "The client-scoped session rule was defined twice and the personal deal page ignored it. One definition (lwa.ts sessionScoped / personalOutOfReach) used by lists, the deal page and the switcher."),
    f("P2", "blocker", "fixed", "Auto-linking by email let a provider attach itself to an existing account. Default is confirm for every provider; outside providers have no setting to skip it."),
    f("P3", "blocker", "fixed", "A provider could assert any address and its session reached everything. Auto-create is limited to the provider's claimed domains; a provider-vouched session reaches that client only until the person steps up."),
    f("P5", "blocker", "fixed", "A mailbox code was accepted as proof when the organisation runs the mailbox. Not offered when the address is client-managed and the account has other clients; password or backup contact instead. 'This isn't my account' releases an address only inside the provider's own domains."),
  ],
  "recovery-contact": [
    f("X2", "blocker", "fixed", "'During account creation' was inferred from a timestamp, so a second session could add an instantly usable backup. Now an explicit session flag."),
    f("X10", "major", "fixed", "A password could be changed without the current one and silently; replacing the backup dropped the old one at once. Current password required and announced; the old backup works until the new one matures and is told."),
    f("P4", "blocker", "fixed", "The backup contact was a single factor an attacker could swap. Changing it needs a proven session, the sign-in address is told, and it can't recover for 7 days; an email move waits 7 days and the old address can cancel."),
    f("P15", "minor", "accepted", "A backup at the same organisation fails with the primary: warned on entry. Support-assisted recovery is a labelled stub (not built)."),
  ],
  "user-setup-invite": [
    f("X9", "major", "fixed", "Admin writes followed the persona on screen, not the signed-in account. They now require the session to be the acting admin's."),
    f("X12", "major", "fixed", "A deactivated row shadowed a re-added person and could be reactivated beside them. Live rows win; reactivation refuses a duplicate."),
    f("P6", "blocker", "fixed", "Any admin could grant any role anywhere. Roles no higher than your own, your offices only; the only managing broker can't be demoted or deactivated; nobody deactivates themselves."),
    f("P10", "major", "fixed", "Membership and persona could drift apart. One write updates both; an invariant test checks every active user has an account and a matching persona."),
  ],
  "migration-auto-create": [
    f("X13", "major", "fixed", "A sign-in stopped 'for the admin' never appeared in the admin's list. The stop is written to the user and shows under Stuck."),
    f("X17", "minor", "fixed", "A legacy sign-in could auto-create for an admin-invited address. Only people who were brought over."),
    f("X18", "minor", "fixed", "A brought-over person the admin invited never showed as stuck, and the other sharer of the address stayed flagged. Invited people follow the invitation; the last sharer is cleared."),
    f("P13", "major", "fixed", "Duplicates and shared addresses in a legacy batch were unhandled. Same person in two products is merged by email; a shared address is stopped and listed for the admin; a deactivated user is refused."),
  ],
  "client-view-all": [
    f("X11", "major", "fixed", "Home applied the brokerage's rules to personal deals under View all. Per-deal strictFor, as on Transactions."),
    f("P8", "major", "fixed", "A removed membership vanished with no trace. The switcher and the account page keep it listed with the end date."),
    f("P9", "major", "fixed", "View all could apply the brokerage's rules to a personal deal or show it to staff. Personal deals live in their own array, open as a labelled light view for their owner only, and the strict module never applies to them."),
  ],
  // ---- Lab run 4a-exploratory (X1–X17), 2026-11-07
  "review-by-closing": [
    f("X1", "major", "fixed", "The per-office review point was a label with no effect. It now moves the due date: 'at submission' = lead days before closing, 'at funding' = the closing date; the card and copy say two points, not three."),
    f("X4", "major", "fixed", "An agent could tick the nudge task away and the Nudge button came back to a dead action. Nudge tasks can't be ticked while the file is unsubmitted; 'nudged' counts any nudge task."),
    f("X15", "minor", "fixed", "Stat label said 'closing ≤ 7 days' while filtering on the review-due date; tooltip said 'at the due date' while escalation is the day after. Labels corrected."),
  ],
  "review-load": [
    f("X2", "major", "fixed", "The assignment was a label: nothing filtered the queue or routed notices by it, while the card promised notices to the assignee. 'Actionable for me' now honours the assignment; the card and panel say notices are not routed (not built)."),
    f("X3", "major", "fixed", "A resubmission after corrections re-picked the lightest reviewer, moving the file away from the reviewer whose rejection it answers. A valid assignee is kept on resubmission."),
    f("X10", "minor", "fixed", "Reassign reused the make-mandatory right, so an office manager couldn't move files in their own office and the broker could be chosen as a target. New review.assign right (broker, office manager in their office, or the assignee); brokers are targets only when no staff reviewer exists."),
    f("X13", "minor", "fixed", "The picker's comment claimed uploaders were excluded; only the agent was. Anyone who uploaded into the file is now excluded."),
    f("X14", "minor", "fixed", "The 'lightest desk gets the next file' hint was computed across all offices while assignment is per office. Shown per office only; two-tier step counting and first-submission waits are not modelled (stated)."),
  ],
  "next-action": [
    f("X12", "major", "accepted", "Asked whether the data-version bump reaches the store: it compares the stored version with the seed's own (buildSeed), so 8 takes effect; /v3 has its own seed and store key. Verified, no change."),
    f("X16", "minor", "fixed", "The collapsed list reset on every visit and Home used a global strict flag while the deal card used the per-deal one. The choice is remembered per viewer; Home uses strictFor per deal."),
  ],
  "standing-waivers": [
    f("X5", "major", "fixed", "Suggestions fanned each exemption over every true condition, so the seed itself proposed waiving the survey on every financed sale. A condition now counts only when it is true of at most half the office's deals of that type and side; exemptions without a requester are skipped."),
    f("X6", "major", "fixed", "A standing waiver could be set on a non-exemptible item with the make-mandatory right. Only exemptible items can carry one; office-mandatory ones still need review.mandatory."),
    f("X7", "major", "fixed", "Derivation at read time flipped submitted-but-unfiled files when a waiver was retired, and a waiver added after submission silently exempted a reviewed item. Nothing is derived on a submitted file (its snapshot is the record) unless it is back for corrections."),
    f("X8", "major", "fixed", "activeWaivers / standingWaiverFor / derivedExemption existed twice (lab.ts and requirements.ts). One definition, re-exported."),
    f("X9", "minor", "fixed", "The override recorded the broker as the requester, had no way back, and failed once the waiver had expired. It now works on the snapshot, records the actor, and liftStandingOverride undoes it."),
    f("X11", "minor", "fixed", "Snapshotting ran on Light Transact files that never showed the waiver. Gated on the strict module."),
    f("X17", "minor", "fixed", "Card mechanism text named applicableRules (it is computeRequirements) and three review points. Cards revised with the revision recorded."),
  ],
  // ---------- 4b (R1–R18), pre-fix snapshot d735720 ----------
  "ai-amendment": [
    f("R1", "blocker", "fixed", "A broker 'confirming' on a locked file changed nothing while the record said confirmed. decideAiAmendment now marks confirmed only when the delegated write happened and returns false otherwise; the dialog says why."),
    f("R7", "major", "fixed", "Any TC could confirm on any deal; the unlocked price write skipped validation. Now worksDeal + writable + changeError, and the dialog gets a boolean."),
  ],
  "ai-prereview": [
    f("R2", "blocker", "fixed", "Bulk approval of AI-cleared rows lost the 'AI-suggested, accepted by' provenance. bulkApproveDocs now records it for every cleared row it approves; test added."),
    f("R9", "major", "fixed", "An amendment upload metered two calls; 'read answers' could be clicked for free re-proposals; Broker OS off still metered; two counters disagreed. One call per document, open proposals must be decided first, aiOn needs Broker OS, aiReviewsUsed is derived from the meter."),
    f("R10", "major", "fixed", "Pre-review on every upload reverses phase 2 K8 and the AGENTS.md honesty rule without saying so. Documented as a 4b decision (brief E); K8 reopened by design; flagged for Dan in 4b-results."),
    f("R14", "minor", "fixed", "Preview highlights and the panel showed with the licence off / outside Broker OS. Both gated."),
    f("R17", "minor", "fixed", "A cleared suggestion the reviewer set aside still sorted as cleared. Rank now needs no outcome."),
    f("R18", "minor", "fixed", "runAIReview / resolveFinding had no callers and an unmetered counter. Removed from the root domain (frozen phases keep their copies)."),
  ],
  "ai-phase-answers": [
    f("R4", "major", "fixed", "The reader echoed the deal's own answers and always proposed two 'No's. Documents now carry an extract (set on upload from the title, or by the seed); the reader reads only that; nothing is proposed where the extract is silent."),
    f("R16", "minor", "fixed", "A lease got a financing proposal the form hides. Financing and manufactured keys are skipped for non-sale deals."),
    f("R12", "minor", "fixed", "Call 45 sat under 'against' while the judge read it as supporting. Filed as evidence with the judge's verdict."),
  ],
  // ---------- Lab run 4c (X1–X18), pre-fix snapshot 3f14544 ----------
  "ai-review-depth": [
    f("X6", "major", "fixed", "Accepting any finding rejected a document, including findings about the deal record (typed answers wrong) and about documents that are absent. Accept now branches on the finding's subject: document defect → rejection through the thread; absent document → correction task; deal-record finding → task to re-check the typed answers."),
    f("X12", "major", "fixed", "F execution findings used the E decision namespace and were decidable nowhere. They join the first look under execution with per-amendment ids; the amendment panel shows the same decision."),
    f("X9", "major", "fixed", "Queue badges and the Home summary showed the report's counts before any metered view. They say 'available' until the report has been opened once."),
    f("X4", "major", "fixed", "A chain's comparedWith and region-less 'unchanged' quotes rendered unverified. Verified like every other quote, or not shown; the rule-9 test covers them."),
    f("X5", "major", "fixed", "The freezer moved regions onto the quote without saying so, and could pick the wrong of two nearby occurrences. Snapping now prefers the window nearest the model's lines, the count is stored per fixture, and the chip and fixture header say line numbers were aligned."),
    f("X11", "major", "fixed", "The rule-9 test forbade any drop (pressure to re-run until clean) and never checked the document hash. Drops are reported; the hash is checked in vitest with a JS-stable scheme."),
    f("X13", "major", "fixed", "Trace text overclaimed: 'reuse' for levels whose output was never observed, 'cda.ts unchanged', miscounted F extras. Corrected to Extend with the reason; the chip says 'stand-in for the service'."),
    f("X15", "minor", "accepted", "E matching is generous (±3 lines, acceptAlso, any consistency finding on the lines). The match rule is stated beside the counts in results.md."),
    f("X17", "minor", "fixed", "Seed states the gates would not produce: a closing check on an amendment that moves no date; approved files failing their own requirements. Checks only for date-moving amendments; approved files carry waivers granted at approval."),
  ],
  "ai-amendment-depth": [
    f("X3", "major", "fixed", "Confirming a term with no field (possession, loan amount, 'other') wrote the model's text, including computed dollar figures, into the history as confirmed. Only price and closing date can be confirmed; other terms are noted (read and understood), nothing written."),
    f("X7", "major", "fixed", "Terms a later amendment superseded were confirmable (Amendment 1's closing date on pkg-f1 would have raised a change request to the superseded date) and counted as to-dos. Marked superseded, no Confirm, excluded from open; Home lists the latest amendment only."),
    f("X16", "minor", "fixed", "Panels and actions used different 'works the deal' rules. One exported worksDealAs; meterAiView checks the actor can see the file."),
  ],
  "ai-phase-depth": [
    f("X1", "blocker", "fixed", "Both G scenarios pointed at locked files on which reading is refused and the panel hid every row, so the Scenarios page promised states the UI could not reach. Locked files now show the recorded reading read-only (metered once); the scenarios test checks what the panel renders."),
    f("X10", "major", "fixed", "The confirm / re-read test ran inside a branch the fixture never took. Tests now confirm a differing proposal (typed HOA vs documents), dismiss a conflict, note a term, acknowledge a reading, and check the record-side comparison."),
  ],
  "ai-cda-depth": [
    f("X2", "blocker", "fixed", "The 'Request says' column was the model's assertion; the record fields added for the comparison were read by nobody. The request side now comes from the funding request / agent plan / title party on the record and agreement is computed in code; the model contributes the document value and its source only. The split compares with the plan on file."),
    f("X8", "major", "fixed", "The 4b AI CDA draft (the money surface P9 cut) still rendered beside the reconciliation on 4c files. Hidden on 4c files."),
  ],
  "ai-discoverability": [
    f("X14", "minor", "accepted", "F scoring lists unexpected execution findings only on clean amendments and chain items never; E counts findings on other packages as unexpected even where the deal record is deliberately stale. Reported as such in results.md; the counts are smoke numbers."),
    f("X18", "minor", "accepted", "The critic was handed a partial diff (generated trace files, seed wiring, route registration omitted). The full tree compiles and 179 tests pass; recorded here so the next critic gets the whole diff."),
  ],
  "ai-cda-draft": [
    f("R5", "major", "fixed", "The price flag was invented from the transaction id and the split flag could never fire. The request now carries a typed price the flag compares with the contract; the split flag compares the agent record's plan with the cap plan the module holds; the 'no flags' line names what was checked."),
    f("R6", "major", "fixed", "The draft ignored the funding request's contributions and the parties. Both are on the draft now."),
    f("R8", "major", "fixed", "Anyone could discard a draft; clearing a flag erased it. Discard needs funding rights; cleared flags stay with who cleared them and are written into the posting history line."),
  ],
  "ai-pay": [
    f("R3", "major", "fixed", "'Contradicted' on one synthesis document cited twice overreached the brief's own rule. Contradiction now meets the grounding bar (claim type, material kind, two origins for commercial / prevalence); below it the claim is a hypothesis with 'no customer source either way'."),
  ],
  "ai-time-saved": [
    f("R11", "minor", "fixed", "The only supporting citation was read after the decision, and 'design choice' misdescribed an open evidence question. The trace now says the two transcript reads were re-opened after the decision; the status is 'hypothesis' (on-card sources show the job, none grounds the claim)."),
    f("R15", "minor", "fixed", "Several 4b tests only asserted inside seed-dependent conditionals. Fixtures built in-test; tests added for R1, R2, R4, R5, R7, R8, R9, R17."),
  ],
  "checklist-import": [
    f("Q1", "blocker", "fixed", "After dismissing one row, Apply paired every later mapping with the wrong row (index vs row number). Rows are now looked up by number; test dismisses before applying."),
    f("Q12", "major", "fixed", "Rows matching an existing Summit step were created again on a second import. Step matches now carry matchesStepId and are skipped."),
  ],
  "checklist-rules": [
    f("Q6", "major", "fixed", "The waiver's 'approver' was always the waiver. Exemptible items: the reviewer waives and is the approver; mandatory or non-exemptible items: the reviewer proposes, the broker approves (approver recorded on approval)."),
    f("Q7", "major", "fixed", "waiveRequirement ignored exemptible and whether the rule applied to the deal. Now only applicable rules; non-exemptible ones need the broker."),
    f("Q11", "major", "fixed", "Trace route pointed at tx-004 (an amendment deal) instead of the land deal tx-4a1; 'lease' listed as a modifier (it is a deal type)."),
    f("Q15", "minor", "fixed", "'Mandatory (agents can't remove or waive it)' and the 'Office mandatory' chip overstated: agents never could; mandatory stops reviewers. Labels corrected."),
  ],
  "reviewer-roles": [
    f("Q3", "major", "fixed", "A per-office grant matched any office through the office-less can(), lighting up dead Approve/Waive buttons elsewhere and letting a grantee spend paid AI reviews on other offices' documents. Grants are per office; the review page, queue and AI review pass the office."),
    f("Q8", "major", "fixed", "The owner could 'resolve' a rejection by ticking the task, gaming time-to-resolution. A rejection task now closes only once the document is no longer denied."),
    f("Q14", "minor", "fixed", "A TC with an approve grant could approve a document they uploaded. Nobody approves their own upload."),
    f("Q16", "minor", "fixed", "Seed promised an overdue rejection but had none (Overdue stat always 0); history tasks pointed at no document. One overdue task seeded; rows keyed on source + rule."),
    f("Q17", "minor", "fixed", "A Houston rejection escalated to the reviewer who rejected it (no office manager there). The rejecting reviewer is excluded; the broker is the last resort."),
    f("Q19", "minor", "fixed", "Opening the Rejections tab wrote the store even when nothing escalated. Now checks first."),
  ],
  "cap-tracking": [
    f("Q4", "major", "fixed", "Seeded ledger entries borrowed live deals (a fell-through deal four times; the deal about to be funded). History entries now carry their own address."),
    f("Q5", "major", "fixed", "With the module on, the funding card showed the mock 10% split next to a cap note saying the split was cut. The split line now comes from the cap module, labelled as computed from mocked amounts."),
  ],
  "onb-template": [
    f(
      "N22",
      "minor",
      "accepted",
      "Required checklist steps apply to in-flight deals at once (unlike onboarding template edits). 'All deals' chip fixed.",
    ),
  ],
  community: [
    f(
      "N21",
      "minor",
      "accepted",
      "Community switch is a demo setting like the others; channel now validated.",
    ),
  ],
  "cda-generation": [
    f(
      "N20",
      "minor",
      "open",
      "Contributions are listed but don't change the agent net shown (Back Office calculates).",
    ),
  ],
  "review-thread": [f("N17", "minor", "fixed", "Trace route pointed at the wrong deal.")],
  "hr-notes": [
    f(
      "N14",
      "major",
      "fixed",
      "'Shared with the agent' notes were never shown to the agent. Now on the agent's Home.",
    ),
  ],
  "broker-checklist": [
    f(
      "N9",
      "major",
      "fixed",
      "Checklist could be unticked after submission and filing ignored it; seed contradicted the rule.",
    ),
  ],
  "pre-review": [
    f(
      "N8",
      "blocker",
      "fixed",
      "Pre-review, bulk approve and CDA generation were 'grounded' on one internal source plus counts. Downgraded to partial.",
    ),
    f("N19", "minor", "fixed", "'Resubmitted' chip fired on any comment."),
  ],
  "offboard-deals": [
    f(
      "N7",
      "blocker",
      "fixed",
      "Released deals could be advanced back into the queue and stayed in lists. Writes refused; hidden from the pipeline.",
    ),
    f(
      "N23",
      "minor",
      "accepted",
      "'Agent closes it here' leaves the deal on an inactive agent; limited login is not built (labelled).",
    ),
  ],
  "closing-check": [
    f("R13", "minor", "fixed", "4b: the locator role substitution turned 'Real Estate' into 'customer Estate' on the trace page. Rule removed; generated files regenerated."),
    f(
      "N6",
      "blocker",
      "fixed",
      "Loose documents (the seeded amendment) couldn't be opened or rejected. 'Other documents' on both pages, deep link from the queue.",
    ),
    f(
      "N11",
      "major",
      "fixed",
      "A bad date cleared the question silently; a second amendment duplicated the change request.",
    ),
    f("N12", "major", "fixed", "changeClosingDate and other deal writes had no actor check."),
    f(
      "N18",
      "minor",
      "open",
      "'No, same date' still leaves the 'Amendment to Extend Closing Date' item switched on.",
    ),
  ],
  "dual-agency": [
    f(
      "N5",
      "blocker",
      "fixed",
      "The in-house pair was never seeded and 'volume counted once' wasn't built. Seeded explicitly; copy now says it's unknown.",
    ),
    f(
      "N13",
      "major",
      "fixed",
      "Linking didn't check address or existing links; unlink only checked one office.",
    ),
  ],
  "associate-reports": [
    f(
      "N4",
      "blocker",
      "fixed",
      "Licence funding block was banner text only, with no way to record a renewal. Enforced in funding; staff record renewals.",
    ),
    f(
      "N16",
      "minor",
      "fixed",
      "Recently active agents showed as quiet; withdrawn recruits showed as onboarding.",
    ),
  ],
  "file-lock": [
    f("Q9", "major", "fixed", "Status rules counted citations the judge called silent as grounding origins (file-lock was grounded on a silent call). A judged citation now grounds only when it supports; file-lock moved to partial."),
    f(
      "N2",
      "blocker",
      "fixed",
      "A deal approved before closing could never be filed: post-closing docs couldn't be uploaded or reviewed. Fixed, with a regression test.",
    ),
    f(
      "N3",
      "blocker",
      "fixed",
      "Filed files still took price, date, exemption and status changes. One writable() guard on every deal write.",
    ),
  ],
  "bulk-approve": [
    f(
      "N1",
      "blocker",
      "fixed",
      "Bulk approve acted on selections no longer on screen. Now only visible rows; selection clears when filters change.",
    ),
    f(
      "N10",
      "major",
      "fixed",
      "Tab count ignored the office filter and the queue hid the office picker. Same predicate now; picker in the queue.",
    ),
  ],
  "training-gates": [
    f(
      "P1",
      "blocker",
      "fixed",
      "Listing gate bypassed via personal context or answering No. Now brokerage-owned and held for compliance.",
    ),
    f(
      "P2",
      "major",
      "accepted",
      "Only agents onboarded through Broker OS have gates; migrated agents need a training import.",
    ),

    f(
      "C1",
      "blocker",
      "fixed",
      "Gates claimed enforcement but nothing read them. Now checked at submission.",
    ),
    f(
      "C9",
      "major",
      "fixed",
      "Gates vanished after activation. Activation now creates the agent record.",
    ),
    f(
      "K2a",
      "blocker",
      "fixed",
      "Answering No cleared the gate. Now logged and sent to compliance.",
    ),
    f("K2b", "blocker", "fixed", "One click completed a course. Staff now verify training."),
    f(
      "K2c",
      "blocker",
      "fixed",
      "Phase 2: Publish listing is blocked too. Direct MLS listing can't be stopped (labelled).",
    ),
  ],
  "onboarding-packet": [
    f("C2", "blocker", "fixed", "Build-new steps turned green. Now 'Not built'."),
    f("C3", "major", "fixed", "Headline ask wasn't the headline flow."),
    f(
      "K7",
      "major",
      "fixed",
      "Packet ran last; duplicate fee step. Packet now goes with the invitation.",
    ),
    f("C4", "major", "fixed", "Four capability labels were wrong."),
    f(
      "C14",
      "minor",
      "open",
      "Aspen's draft is a timestamp, not derived content. Plan now follows the Back Office setting.",
    ),
    f("C7", "major", "fixed", "Phase 2: offboarding plan for active agents."),
    f(
      "C10",
      "major",
      "fixed",
      "Phase 2: brokerage and office items are editable; state defaults locked.",
    ),
    f("C11", "minor", "open", "'Waiting on' shows one party when both owe work."),
  ],
  "onboarding-scope": [
    f(
      "P3",
      "blocker",
      "fixed",
      "Anyone could complete a recruit's items, including the W-9. Now the recruit, or staff with rights.",
    ),
    f(
      "P12",
      "minor",
      "fixed",
      "Compliance saw commission plans in headers and the agents table. Hidden (UI only).",
    ),
    f("P15", "minor", "fixed", "Offboarded people could still act and see banners."),

    f("C6", "major", "fixed", "No office scoping in onboarding."),
    f(
      "K3",
      "major",
      "fixed",
      "Most writes had no permission check. Guards now live in actions.ts.",
    ),
    f("K4", "major", "fixed", "Funding, filing and invites weren't office-scoped."),
    f(
      "K4b",
      "major",
      "fixed",
      "Phase 2: tax and pay documents are managers-only, enforced in actions.",
    ),
    f(
      "C5",
      "major",
      "fixed",
      "Recruits saw Transact before setup. Nav is limited until activation.",
    ),
    f("C8", "major", "fixed", "Corrections dropped when the recruit had no login."),
    f("C12", "minor", "fixed", "Duplicate email and past start dates were accepted."),
    f("C13", "minor", "fixed", "Agent-owned items were credited to staff."),
  ],
  "signlink-intake": [
    f(
      "K14",
      "minor",
      "fixed",
      "Accepting an applicant routed no task. The sponsor now gets one (plan still defaults).",
    ),
  ],
  "two-tier-review": [f("K11", "minor", "fixed", "Broker task stayed open after final approval.")],
  "field-locks": [
    f(
      "K10",
      "major",
      "fixed",
      "No validation, wrong task closing, hard-coded Austin routing, CDA not told.",
    ),
  ],
  "funding-cda": [
    f(
      "K6",
      "major",
      "fixed",
      "Page calculated pay while saying it doesn't; late table funding not flagged.",
    ),
    f(
      "K15b",
      "minor",
      "accepted",
      "The CDA is both an agent upload rule and a Back Office output.",
    ),
  ],
  "qbo-sync": [f("K6b", "major", "fixed", "QuickBooks steps weren't labelled not built.")],
  "ai-metering": [
    f("K8", "major", "accepted", "Every upload ran AI and charged the meter. Fixed in phase 2 (AI only on request); reopened by design in 4b (brief E: pre-review on upload, metered, switchable in the demo panel, licence + Broker OS only). Dan to confirm the agent's upload may spend the brokerage's metered calls."),
  ],
  "guided-intake": [
    f("K5", "major", "fixed", "Trace statuses, classes and locators were too generous. Corrected."),
    f(
      "K9",
      "major",
      "fixed",
      "Turning the licence off stripped rules from in-flight deals (D4). Deals now finish strict.",
    ),
  ],
  offboarding: [
    f(
      "P4",
      "major",
      "fixed",
      "Receiving agent wasn't validated (nobody, self, broker, someone leaving).",
    ),
    f("P5", "major", "fixed", "Unwired seat and roster steps showed done. Now manual ticks."),
    f(
      "P6",
      "major",
      "fixed",
      "Deals in review moved to a new agent, changing who gets paid. They now stay; broker decides.",
    ),
    f("P11", "minor", "fixed", "Trace didn't say this is parity with Workspace terminate."),
  ],
  "home-banner": [
    f("P7", "major", "fixed", "Office managers could pause any campaign."),
    f(
      "P8",
      "major",
      "fixed",
      "Impressions inflated on every load and by staff. Now once per agent per day.",
    ),
    f(
      "P9",
      "major",
      "accepted",
      "Slot sat above must-acknowledge notices. Dan chose the top (Oct 31): kept compact, agents only, notices stay first in Needs your attention.",
    ),
    f(
      "P10",
      "major",
      "fixed",
      "Trace overstated support (D5) and didn't flag sponsored content as post-MVP.",
    ),
    f("P14", "minor", "fixed", "Banners accepted empty audiences, bad dates, unnamed vendors."),
    f(
      "P8b",
      "minor",
      "accepted",
      "Counting happens in the browser in this prototype; production counts on the server.",
    ),
  ],
  "office-reports": [
    f("K12", "minor", "fixed", "Turnaround showed 0.0d; staff-hours claim overstated."),
  ],
  "version-flip": [
    f("Q2", "blocker", "fixed", "Data version wasn't bumped, so browsers with phase 3 state hydrated it and saw none of A–D. Version 7."),
    f("Q10", "major", "accepted", "'Reads proven' is file-level: one logged read of the Gong summary covers every call cited from it. The proof text and the stat now say so; per-transcript reads are logged where the citation is a transcript."),
    f("Q13", "minor", "fixed", "Eight locators carried customer names the trace page rendered. Locators now name roles; the test checks loc too."),
    f("Q18", "minor", "fixed", "A recognition post by an office manager in another office (createPost would refuse it) and the wrong office name; the reassigned funding deal kept its old agent on the request and uploads."),
    f(
      "N15",
      "major",
      "fixed",
      "New tests missed the failing paths and two were vacuous. Rewritten; 34 tests.",
    ),
    f(
      "N24",
      "minor",
      "accepted",
      "Learning view counts findings linked to features; phase 1/2 split for older features is a heuristic.",
    ),

    f("P16", "minor", "fixed", "Tests missed the P1-P8 holes. Added as regression tests."),

    f(
      "K1",
      "blocker",
      "fixed",
      "This page claimed 8 of 8 critic findings fixed. Now lists all of them honestly.",
    ),
    f("K13", "minor", "accepted", "First pass has its own demo data, so deal numbers differ."),
    f("K16", "minor", "fixed", "Phase 2: domain tests (npm test)."),
    f("C15", "minor", "open", "Accessibility and testability gaps remain."),
  ],
};
