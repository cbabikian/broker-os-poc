> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

# Broker OS POC — architecture

Rapid prototype of Broker OS on the Foundation OS (Helix 3) shell. Fictional data:
Summit Realty Group, three Texas offices. Not production code.

## Product boundaries (keep them visible in the UI)
- **Platform (Foundation)**: identity, hierarchy, roles, ownership switcher.
- **Transact**: transaction file, documents, checklists. Light by default.
- **Broker OS module** (license `brokerOS`, brokerage ownership only): Texas state defaults +
  brokerage additions, phase-aware requirements, block-or-warn submit gate, exemption
  requests, review queue, Approval → Confirmation → Funding → Filing, Notices, Funding,
  Office Reports, Agent onboarding. Mark Broker OS-only UI with `<BrokerOSTag />`.
- **Back Office**: system of record for money. Funding/CDA figures are read-only mocks here.
- **AI review**: separate charged add-on (license `aiReview`), suggestions only.

## Code layout
- `src/domain/` — the single model. `types.ts`, `seed.ts` (deterministic demo data, fixed
  "now" Oct 28 2026), `rules.tx.ts` (generated from Workspace TX profiles; do not hand-edit),
  `requirements.ts` (requirement states + submit gate), `actions.ts` (all writes),
  `permissions.ts` (`can(actor, action)` — never inline role checks), `queue.ts`,
  `onboarding.ts` (onboarding templates per jurisdiction/office, activation setup plan with
  Reuse/Build/Unknown capability classes, derived stage/progress/gates, seed recruits), `store.ts`
  (one store, localStorage key `brokeros-poc-v2`), `format.ts`.
- `src/components/kit/` — page kit and the one status vocabulary (chips, lanes, stages,
  DealLink). Build every page from these.
- `src/components/foundation/` — shell: SideNav (Helix order), TopBar, DemoPanel, Aspen.
- `src/features/transaction/` — RequirementList, SubmissionWizard, AmendmentDialog.
- `src/features/onboarding/parts.tsx` — onboarding chips, progress bar, "Why this exists" evidence note.
- `src/routes/` — `/`, `/tasks`, `/calendar`, `/transactions`, `/transactions/$txId`,
  `/reviews`, `/reviews/$txId`, `/checklists`, `/funding`, `/notices`, `/reports`,
  `/onboarding` (staff pipeline + template, or the new agent's own checklist),
  `/onboarding/$recruitId` (staff record: review, Aspen-prepared setup, activate),
  `/trace` (evidence trace), `/v1/...` (frozen first pass),
  `/p/$` (placeholders, titles in `src/lib/navPages.ts`).

## Four phases in one app
- **Phase 4** lives at the root and is the one to change. It starts as a copy of phase 3.
- **Phase 3** (Nov 2, plus the Nov 5 evidence-relevance trace) is frozen under `src/v3/` and `src/routes/v3/`
  (routes `/v3/...`, store key `brokeros-poc-phase3`), copied from commit ac36fa8 with imports and links prefixed.
- **Phase 2** (Oct 31) is frozen under `src/v2/` and `src/routes/v2/` (routes `/v2/...`, store key
  `brokeros-poc-phase2`), copied from commit 553a591 with imports and links prefixed.
- **Phase 1** (Oct 28) is frozen under `src/v1/` and `src/routes/v1/` (store key `brokeros-poc-v1`).
- Don't edit the frozen phases. The top bar's Phase 1 / 2 / 3 / 4 switch (`components/VersionSwitch.tsx`)
  maps the current path between them; `/trace?tab=learning` links each scenario to every phase.
- When phase 5 starts, freeze phase 4 the same way (`src/v4`, routes `/v4`).

## Traceability (keep it current)
- `src/trace/features.ts`: every feature, its evidence (cited by source + locator, paraphrased:
  never paste customer quotes), decisions (D1-D9), capability ids and Reuse/Extend/Build/Unknown
  dependencies. Add an entry when you add a feature, and a `<TraceTag id="..." />` next to it.
- `src/trace/capabilities.gen.ts`: generated from the intelligence layer's
  `intelligence/competitive/trace.json` by `scripts/gen-trace-capabilities.py`. Don't hand-edit.
- `src/trace/critic.ts`: findings from independent AI critic runs and their state. Never mark a
  finding fixed without re-checking it.
- The Evidence switch in the top bar shows the tags; `/trace` shows the whole matrix.

## Honesty rules for the demo
- Build-new steps show "Not built", never done. Extend steps that are mocked say "Simulated".
- Money is calculated by Back Office; Broker OS shows figures labelled as mocked.
- AI runs only under the `aiReview` licence (and Broker OS ownership), is shown as a paid add-on with a visible meter, and never decides anything: it suggests, a person accepts. Since 4b the pre-review runs as documents land (switchable); phase 2's "only when a reviewer asks" rule is superseded by the 4b brief.
- Permissions are checked inside `domain/actions.ts` (`allowed()` / `canIn()` with the record's
  office), not only by hiding buttons.

## Phase 2 (Oct 31)
- **Home banner slot** (`features/home/SponsoredSlot.tsx`, `/promos`): last on an active agent's Home,
  labelled by source (brokerage / sponsored vendor / Lone Wolf), hideable for a week. Vendor and
  Lone Wolf offers are brokerage opt-ins. Impressions count once per agent per day (browser-side
  here; server-side in production). Targeting and opt-ins live in `promosFor` (queue.ts).
- **Offboarding** (`features/onboarding/Offboarding.tsx`): working deals move to a validated
  receiver; deals already in review or approved stay put for the broker to settle in Back Office.
- **Template edits** go through `setTemplateOverrides` (onboarding.ts), kept in sync by the store.
  State defaults are locked; edits apply to new invitations only.
- **Tax/pay documents** carry `sensitive` and need `onboarding.sensitive` to complete or review.
- **Training gates** apply to brokerage-owned deals whoever opens them, at Publish listing and at
  submission; a gated answer turned to No sets `answerCheck` until compliance resolves it.

## Phase 3 (Nov 2)
- **Deep review**: New documents queue (`features/review/NewDocsQueue.tsx`, pre-review on unsubmitted
  deals, bulk approve of visible rows only); every rejection needs a reason + note (`decideDoc` in
  actions.ts) and lands on the document's `thread`; `confirmClosingDate` answers the amendment check
  (locked files → change request); filing needs post-closing + approved post-closing items + required
  checklist steps, then `filedAt` locks the file (`writable()` guards every deal write).
- **Gaps**: broker checklist (`brokerChecklist`, `checklistFor`), in-house linking, CDA + contribution
  letters without Back Office, offboarding per-deal plan, Associates report, training record, HR notes,
  applicant pre-qualification, optional Community module. Seed additions live in `domain/seed.p3.ts`.
- **Trace per phase**: every feature has a phase (`trace/phases.ts` `phaseOf`); `/trace?tab=learning`
  shows each phase's evidence, critic and lessons, then the same scenarios at phase 1, 2 and 3.
  Add new phase features to `trace/features.p3.ts` (or a new file per phase) and extend `PHASES_SUMMARY`.
- No new AI in phase 3 by design; phase 4 is the AI-native pass.

## Phase 4a (Nov 6)
- **Evidence process, in this order:** `src/trace/cards.ts` (question cards, written and committed before any
  read) → every source opened through the intelligence layer's `read_log.py` (session fable-4a) → verbatim
  excerpts in `learning/relevance/runs/4a/excerpts.json` there (git-ignored; this repo keeps paraphrase +
  locator only, no customer names) → the two-pass citation judge → `scripts/gen-trace-4a.py` writes
  `citations.4a.gen.ts` (with judge verdicts) and `retrieval.4a.gen.ts` (read order from the log). Don't
  hand-edit the two generated files; re-run the script. `features.4a.ts` holds the 18 features' metadata;
  `relevance.ts` sets status (a judged citation grounds only when it supports; a judged "contradicts" holds
  grounded at partial; `designChoice` keeps a declared design choice). The phase 3 trace stays in
  `features.p3.ts` for comparison and is not shown at the root.
- **A · checklist rules:** `domain/rules.tx.4a.ts` extends the generated TX defaults (`TX_UNLESS` deletions,
  `TX_MODIFIER_RULES` inserts; land, manufactured, in-house, financing). `RuleItem` / `ChecklistItem`: level
  required / recommended (Suggested) / optional, `when` + `unless`, source state / brokerage / office / agent,
  `officeId`, `mandatory`, `txId`, `addedBy`. `dealConditions` sets in-house from the link. Waivers: an
  exemptible item is waived by a reviewer with `review.waive` (approver = reviewer); a mandatory or
  non-exemptible one is proposed and approved by `review.mandatory` (`decideExemption`). Agents add their own
  steps on one deal (`addAgentChecklistItem`); nobody removes a mandatory item without `review.mandatory`.
- **B · import:** `domain/importer.ts` (CSV, source detection, mapping, readiness per office) +
  `importSamples.ts` (four fictional exports). Nothing changes until `applyImport`; rows matching an existing
  rule or step add nothing. The generic competitor CSV is a design choice.
- **C · reviewer roles:** `BrokerageSettings.reviewRights` (grants per person per office) are mirrored into
  `permissions.ts` by the store (`setReviewGrants`); `can()` honours only "all offices" grants, `canIn()` the
  office ones, so UI buttons must pass the office. Rejections create owned tasks (due `rejectionDueDays`,
  escalation to the office's notice-holder, never the rejecting reviewer); a rejection task resolves only
  when the document is no longer denied; `queue.ts` `rejectionRows` / `medianResolutionHours`. Nobody
  approves a document they uploaded.
- **D · cap tracking (proposed, D11):** `settings.capTracking` off by default; `domain/cap.ts`; `postCDA`
  writes `capLedger` entries and cap notices; every surface shows "Proposed · D11". Money stays mocked.
- **Community** is broadcast-first: `office_news` / `recognition` need `notices.send`; the feed
  (`haves_wants` / `open_houses`) needs `settings.communityFeed`.
- Data version 7. Critic Q1–Q19 in `trace/critic.ts`; report in the intelligence layer
  (`products/broker-os/poc-v4/critic-2026-11-06-4a.md`); results in `4a-results.md` there.

## Lab run 4a-exploratory (Nov 7, branch `lab/4a-exploratory` from cdace2b)
- **Intelligence Lab experiment:** same brief and rules as 4a with one dial changed (Innovation freedom: Exploratory).
  Four **hypothesis** features: built for a problem the evidence shows, that nobody asked for; each tagged
  `hypothesis` in the trace with problem / mechanism / non-leading validation question / segment (`src/trace/cards.lab.ts`,
  `features.lab.ts`; `relevance.ts` keeps the status at hypothesis and records what the rules alone would say).
  Process as 4a: cards committed first, reads logged (session `lab-4a-exploratory`), excerpts in the intelligence
  layer's `learning/relevance/runs/lab-4a-exploratory/`, judge run of the same name, `scripts/gen-trace-4a.py --run
  lab-4a-exploratory --session lab-4a-exploratory` writes the two generated files.
- **Domain:** `domain/lab.ts` (pure) + actions. H1 `reviewDueDate` / `dueRows` / `nudgeAgent` (one nudge task per deal,
  not tickable while unsubmitted; `settings.reviewPoint[office]` = "submission" (due lead days before closing) or
  "funding" (due on the closing date); `review.nudge` right). H2 `Transaction.reviewerId` set at submission to the
  least-loaded `canIn(doc.review)` holder (never the agent or an uploader; broker last), kept on resubmission,
  re-validated by `assignedReviewer`; `reassignReview` (assignee, or `review.assign`: broker / own-office manager);
  the assignment filters "Actionable for me". H3 `nextAction` (correct → wait → document → step → closing date →
  submit) on the agent's deal page and Home; the requirement list is collapsed for the agent (per-viewer choice).
  H4 `settings.standingWaivers` (exemptible items only; office-mandatory needs `review.mandatory`; "all offices"
  needs the right everywhere) derived by `computeRequirements` on unsubmitted files, snapshotted into
  `tx.exemptions` at submission, per-deal `overrideStandingWaiver` / `liftStandingOverride`, suggestions for
  conditions rare in the office. Seed `seed.lab.ts`, data version 8.
- Critic P1–P16 (plan) and X1–X17 (build) in `trace/critic.ts`; report and results in the intelligence layer
  (`products/broker-os/poc-v4/critic-2026-11-07-lab-4a-exploratory.md`, `learning/lab/runs/4a-exploratory/results.md`).
## Phase 4b (Nov 6, evening)
- AI inside the flows, on top of 4a; brief `products/broker-os/poc-v4/4b-brief.md` (rules 1–9), trace in
  `trace/cards.4b.ts` (cards before retrieval), `features.4b.ts`, generated `citations.4b.gen.ts` /
  `retrieval.4b.gen.ts` (`scripts/gen-trace-4a.py … --run 4b`; session fable-4b; judge run 4b).
- **The AI is simulated.** `domain/ai.ts` is a pure, deterministic function of what a document "says"
  (`DocFile.extract`, set on upload from the title or by the seed) and a hash of its name; no model is called. Every AI output in the UI carries "AI suggestion · simulated"
  (`features/ai/AiBits.tsx`). Don't present it as a model.
- **Metered (D6).** Every call lands in `data.aiCalls` (`meter()` in actions.ts); `AiMeter` shows the month by
  kind; `AiPriceCard` replaces each flow while `licenses.aiReview` is off. `settings.aiOnUpload` (default on)
  runs the pre-review and the amendment read inside `uploadDoc`.
- **Nothing decides itself.** E `acceptAiSuggestion` goes through `decideDoc` (thread says "AI-suggested,
  accepted by …"; `overrideAiSuggestion` records a hand decision). F `decideAiAmendment` confirms through
  `confirmClosingDate` / `requestChange`. G `decideAiAnswer` applies through `setCondition`. H `decideAiCda`
  refuses while a blocking anomaly stands and posts through `postCDA`; `clearAiAnomaly` records the check.
- `domain/cda.ts` holds the CDA figures (moved from routes/funding.tsx) so the draft and the page agree.
- `relevance.ts`: with nothing supporting, judged contradictions that meet the grounding bar (claim type, kind,
  two origins for commercial / prevalence) → "contradicted"; on-card sources below that bar → "hypothesis"
  (ai-pay, ai-time-saved); nothing on-card → "design choice". Critic R1–R18 in `trace/critic.ts`.
- Seed `domain/seed.4b.ts`, data version 8.

## Tests
`npm test` runs `tests/domain.test.ts`, `tests/domain4a.test.ts`, `tests/domainLab.test.ts`, `tests/relevance.test.ts`,
`tests/relevance4a.test.ts` and `tests/relevanceLab.test.ts` (vitest) against `src/domain` and `src/trace`. Every
critic finding that was fixed in the domain gets a regression test there.

## Conventions
- Pages render client-side only (`defaultSsr: false` in `src/start.ts`) because demo state
  lives in localStorage.
- Every write goes through `domain/actions.ts`; every permission through `can()`.
- Persona, ownership, licenses and settings switch in the Demo panel (top bar).
- Checks: `npx tsc --noEmit`, `npm run build`.

## Agent onboarding (Broker OS)
- Personas: **Ava Mitchell** is a new agent mid-onboarding (agent-side checklist); staff personas
  see the pipeline. Regular agents (Jordan) don't get the Onboarding nav item.
- Requirements = state defaults (locked) + brokerage additions + office additions, per
  jurisdiction. BC exists only to show the template is configurable.
- Training items can carry a `gate`. Gates are enforced at submission (`gateBlocks` in
  requirements.ts), staff verify training, and the record follows the agent after activation
  (activation creates the Person). Listing-time enforcement is not built.
- The invitation and signing packet go out at invite; the rest runs at activation: prepare (Aspen)
  → confirm → run. Steps marked `needsPerson` (Back Office) must be ticked by staff. Classes and
  evidence come from the intelligence-layer capability check.
- Applicants from the brokerage's Authentisign sign-link are accepted by staff before any invite.
- Submitting an item creates an `onboarding` task for the sponsor; a correction creates one for the
  new agent.

## Lab run 4c (Nov 9, branch `lab/4c` from main 9a39004 with broker-os-v4b merged)
- **Scope run on the AI track (baseline 4b, dials balanced / standard / standard):** the four 4b AI flows read the file
  instead of a title, and every flow is findable. Brief `products/broker-os/poc-v4/4c-brief.md` in the intelligence layer;
  plan critic P1–P18 and build critic X1–X18 in `critic-2026-11-09-lab-4c.md` there and `trace/critic.ts` here.
- **The AI is recorded, not simulated.** `src/fixtures/ai/documents/*.json` are six fictional Summit Realty packages
  (page text with line numbers, written by a fresh subagent with the planted-issue answer key in `tests/ai-answer-key/`);
  `src/fixtures/ai/prompts/*.v1.md` are the prompts (written by another fresh subagent that never saw the key);
  `src/fixtures/ai/runs/*.json` are 23 model runs (fresh sessions, no files; a stand-in for form-recognition-service,
  not its output) frozen by `scripts/freeze-ai-runs.py`, which drops any quote that does not occur at its region's lines
  (±2) and aligns off-by-a-line regions (`snapped`). `scripts/score-ai-runs.py` scores them blind against the key: counts,
  never percentages. Don't hand-edit a fixture; change the prompt (v2), re-run, re-freeze, re-score, and report both runs.
- **Rule 9 everywhere:** `region = {documentId, page, lineStart, lineEnd}` plus a verbatim `quote`; `quoteVerified()`
  (`src/fixtures/ai/index.ts`) runs again at render time, so nothing unsourced reaches the UI. No bounding boxes.
- **Domain:** `domain/ai4c.ts` (pure readers: `firstLook` incl. the amendments' execution findings, `amendmentReading`
  with superseded terms and downstream predictions, `phaseAnswers` with consequences, `reconciliation` whose request side
  is the record's with agreement computed in code, `aiSummaryFor`); `domain/seed.4c.ts` (six deals, `tx.aiPackageId`,
  `DocFile.pkgDocId`, data version 10); actions in `actions.ts` (4c section): `meterAiView` once per (flow, record,
  fixture version) for a viewer who can see the file; `decideFirstLookFinding` (accept → reject the document through
  `decideDoc`, or a task for an absent document / a deal-record finding); `acknowledgeReading`, `confirmTerm` (price and
  closing date only, never a superseded term, through the locked-field paths), `noteTerm`, `dismissTerm`; `readAnswers4c`
  (manual, keeps confirmed), `decideAnswer4c`; `decideCheck`; `resetScenario` (one deal's subtree). The G answers never
  move from F; H never computes or writes money.
- **UI:** `features/ai/Ai4cBits.tsx` (label, source line, page-text viewer), `FirstLookPanel` (centre pane of
  `/reviews/$txId` on 4c files, toggle First look / Document), `AmendmentReadingPanel` + banner, `Deal4cDocs`,
  `PhaseAnswersPanel` (read-only on locked files), `ReconciliationPanel` (4b draft hidden on 4c files), `AiHomeSummary`,
  `/scenarios` (`features/ai/scenarios.ts`, promises tested in `tests/aiScenarios.test.ts`). Queue badges and Home say
  "available" until a report has been opened (metered) once.
- **Trace:** `cards.4c.ts` (committed first), reads logged under session `lab-4c`, judge run `lab-4c` (28/28), generated
  `citations.lab-4c.gen.ts` / `retrieval.lab-4c.gen.ts`, `features.4c.ts`; filter "New in 4c (AI reads)" on `/trace`.
- Tests: `tests/domain4c.test.ts`, `tests/aiScenarios.test.ts`, `tests/relevance4c.test.ts`.

## Phase 5: getting people in (onboarding), 2026-11-09

Platform work shown in the Foundation shell (not Broker OS: no `<BrokerOSTag />`). Everything is simulated: no real
Auth0 tenant, provider, mailbox or SMS; messages go to a prototype inbox (`data.lwa.outbox`).

- **Model** (`domain/lwa.types.ts`, on `AppData.lwa`): `LwaAccount` (the person's login; theirs, not a client's),
  `PlatformUser` (their membership in Summit: role, offices, status; mirrored to `Person` in the same write),
  `Invitation` (14 days; the emailed link carries a `mailToken`, a copied link does not), `IdentityProvider` (system =
  TransactionDesk / zipForms; external = "Northline Franchise SSO" with claimed domains), one-time codes (purpose +
  subject bound, single use, 10 minutes, 5 tries), the session, an identity clock offset. Personal-client deals live in
  `AppData.personalTransactions` (`tx.owner === "personal"`), never in `transactions`.
- **Rules** (`domain/lwa.ts`, pure): three resolvers decide what a person sees next, so no screen asks whether they
  have an account: `resolveInvite`, `resolveSso`, `resolveSignup`. `proofOptions` decides which proof counts (a code to
  a client-managed mailbox is not proof when the account has other clients). `clientsFor`, `userStage` / `stuckReason` /
  `funnel`, `grantableRoles` / `manageableOffices` / `canManageUser`, `migrationRows`, `identityProblems` (invariant).
- **Writes** (`domain/actions.lwa.ts`, re-exported from `actions.ts`): every pre-sign-in write takes a proof and checks
  it in the action; every admin write checks `users.manage` / `idp.manage`, role rank and offices. Results are
  `{ ok } | { ok: false, error }`. Security settings need a session the person proved (not a provider-vouched one).
- **Client context:** `ClientContext = "all" | "brokerage" | "personal"`, default `"all"` (View all). Test for the
  brokerage context with `client !== "personal"`, never `=== "brokerage"`. `strictFor` is false for a personal deal.
- **UI:** `/users` (People with the stuck funnel, Sign-in providers, Brought over), `/account`, `/lwa` (standalone
  sign-in screens in `features/lwa/LwaFlow.tsx`, built from `features/lwa/ui.tsx`; look follows the earlier "LWA
  Onboarding v2" proposal), the switcher in `SideNav.tsx`, the "N more elsewhere" line and Client column on
  `/transactions`, `RecoveryNudge` on Home, twelve walks on `/scenarios` (`features/lwa/scenarios.ts`).
- **Don't** tell an admin whether an address already has an account; don't add a setting that lets an outside provider
  link to an existing account without the person confirming; don't sign a person out because a link was for another
  address. Seed data: `.example` domains and invented names only (`domain/seed.5.ts`, data version 11).
- **Trace:** `cards.5.ts` (committed first, ea1e4b7), reads under session `lab-5`, judge run `lab-5` (24/24), generated
  `citations.lab-5.gen.ts` / `retrieval.lab-5.gen.ts`, `features.5.ts`; filter "Phase 5 (onboarding)" on `/trace`.
- Tests: `tests/domain5.test.ts`, `tests/relevance5.test.ts`.

## Phase 6: access built around the person (lab run 6)

- **Rules live in `domain/access.ts`** (pure): editions, roles with one scope (`own` / `offices` / `all`), products per person (role defaults − removes + adds), seats, `txAccess` (personal split first, then own unless an archive copy says the file stayed with an office, role scope, team lead, assistant), `previewMove` (D16), `planFeedSync`, `previewUpgrade`.
- **Writes live in `domain/actions.access.ts`** and go through `write()`: the change runs on a copy and commits only if seats and identity invariants still hold. A refused write changes nothing. Phase 5's `run()` also checks seats.
- **`visibleTransactions` delegates to `txAccess`** when `data.access` exists, so the list and "Who can see this file" can't disagree. Don't add another visibility rule anywhere else.
- **One role per person per client.** Never create a role to change one person's products: use `setProduct`.
- **Every role, office and product line carries a `Src`** (person, feed, upgrade, seed). The feed never writes Summit (Pro) roles or products; a locked person change survives the feed; feed deactivation always wins.
- **Seed v12** (`seed.6.ts`): Mia (assistant to Jordan), Rachel Nguyen (team lead), Cedar Ridge (Broker Edition) and Pinewood (Broker Lite) as member-benefit brokerages of a fictional association, a pending roster file, and an upgrade with one matched and one conflicting account.
- **Trace:** `cards.6.ts` → `features.6.ts`; citations and retrieval generated for `lab-6`. Tests: `tests/domain6.test.ts` (hand-written access matrix), `tests/relevance6.test.ts`.

## Run 8: story v2, a DRAFT positioning (lab run 8, 2026-11-13, branch `lab/8` from `lab/7`)
Built unattended so Dan can judge positioning v2 draft 2. **D22 is still the locked positioning; nothing in this run is a decision.**
- **Page** `/broker-os` (`src/domain/claims.ts`, `src/routes/broker-os.tsx`): draft banner, sub-line with its status beside it, pillars in the order Rules, Pay, People, a 13-row status table (`STATUS`: today / joined / in this prototype), `?for=affiliate` variant. Every claim is exactly one kind: a walk step (by stable id), In development (optionally "See it simulated"), Separate products today, or Target. Tested in `tests/domain8.test.ts`.
- **Ledger** (`src/domain/ledger.ts`, `actions.ledger.ts`, `features/funding/LedgerPanel.tsx`): approving a payout freezes a `posting` on the payout request; `ledgerFor` derives entries; a correction is a reversal plus a replacement (`correctPosting`, payout approvers of that office only, reason required, fee deductions only, returns bounded by fees charged). Amounts are cents and shown to the cent. **Simulated**: nothing is sent anywhere. Seed version 14 (`seed.8.ts`).
- **Walks** (`src/domain/walks.ts`): four walks, `ledger` first (9 steps), then `rules`, `pay`, `people`. Steps have stable `id`s: point at steps by id (`stepIndex`), never by number. Each walk ends on its measure via `ladder(measure, how)`.
- **Trace**: `cards.8.ts` (blind subagent, committed before logged reads), `features.8.ts`, generated `citations.lab-8.gen.ts` / `retrieval.lab-8.gen.ts`. The run's header in `features.8.ts` says what was and was not blind. Critic findings (plan, build, product-marketing, buyer test) are in `critic.ts`; many are open on purpose.
- **Open for Dan**: whether v2 replaces D22; the sub-line's tense; whether the one-deal walk is a pillar; an ask on the page; legal review of the affiliate data-ownership sentence.

## Run 9: corrections of three kinds, one status vocabulary (lab run 9, 2026-11-14, branch `lab/9` from `lab/8`)
Three builders' branches (`lab/9a`, `lab/9b`, `lab/9c`) merged, then one merge pass. **Story v2 is still a DRAFT positioning; D22 remains the locked decision. Nothing in this run is a decision.**
- **Corrections** (`src/domain/ledger.ts`, `actions.ledger.ts`, `features/funding/LedgerPanel.tsx`): `correctPosting(txId, input)` takes three kinds: a fee deduction, `{kind:"split", plan}` (wrong plan applied; the plan on the agent's record is not changed) and `{kind:"cap", capPaidBeforeCents}` (cap position was wrong). Every correction is a reversal plus a replacement with who, when and why. A split or cap correction also appends an `adjustment` line to the cap ledger (never edits one), effective at the original approval (`effectiveAt`, `recordedAt`, `correctionId`, `positionFix`), and tells the agent and the managing broker the difference against what was approved. Later payouts of the same agent are replayed and flagged (`needsCorrection`); nothing is corrected automatically. Collecting from or paying the agent, and a second person's approval: **Not built**. Still **stand-in data**: nothing is sent anywhere.
- **Own payout**: the paid agent can neither approve nor correct their own payout, whatever roles they hold (`OWN_PAYOUT`).
- **Payout cards** (`payoutCard`, `reviewedApproved`): figures foot to the cent, render from the standing entry, and name who reviewed and who approved.
- **Cap ledger page** (`features/funding/CapLedger.tsx`, `capLineNote`, `overCapText`): adjustment lines carry an "Adjustment" chip, "effective … · recorded …", the correction's reason and, for a cap correction, the position fix; one line says when a year stands over the cap.
- **Payout request** (`src/domain/payoutRequest.ts`): read-only from the file (price, commission) and the agent record (plan). `FundingRequest.requestedPrice / requestedSplit / requestedClosingDate / requestedTitleCompany` are deleted. AI comparisons are file against document against plan. No decision ids or unlabelled pricing hints on product screens ("Pricing not set").
- **AI fixtures**: the recorded runs under `src/fixtures/ai/runs/` were hand-reworded by `scripts/reword-ai-fixtures-9b.py` and carry `editedAfterRun`. **They are no longer verbatim model output**; do not present them as such. The prompt files are as they were when the runs were recorded and still name fields that no longer exist.
- **Walks** (`src/domain/walks.ts`): six walks with stable step ids: `ledger` (10 steps, the maximum: cap, file, review, request, payout, entry, correct, capfix, agent, close), `rules` (7), `pay` (8), `people` (6), and two short walks with no headline measure, `deadline` (2) and `leaving` (5). `capfix` applies `WALK_CAP_FIX` (`seed.9.ts`) through `correctPosting`; the cause is cap history from before Broker OS that was incomplete, not a mistake made in Broker OS: share $600 to $300, net $8,155 to $8,455 (+$300 from that correction, +$250 against the payout first approved). Coach notes say "stand-in data" for the ledger, the cap figures and the listing feed.
- **Status vocabulary** (`src/domain/claims.ts`, `/broker-os`): a closed list (Available today (separate product) / In this prototype / Planned) plus one flag, "stand-in data", on every claim whose step is in `SIMULATED_STEPS`. The status table has one row per pillar claim plus four chain steps. "Available today" comes from a read of source code and the capability map on 2026-11-14 and is **not confirmed by product owners**; six rows were not part of that read and say "Not checked". The count sentence is computed from the rows (`statusAbove`).
- **Critic fixes (same run)**: a cap position above the cap is accepted as the true figure (no invented position fix; `over` stays honest). A plan correction to or from a plan with a different transaction fee is refused (`NOT_BUILT_FEE`: **Not built**) and left out of the picker. Ledger entries, correction reasons and the cap ledger page are visible by one rule, `seesPayoutLedger` in `permissions.ts`: an agent-role viewer only where they are the paid agent (never an agent they assist); staff only if they can approve payouts for that office or are a broker covering it. The own-payout rule also covers `aiDraftCda`, `clearAiAnomaly` and `decideCheck`. On the page, `rules-mls`, `why-one` and `aff-join` are Planned (no step); `standIn` is derived from the step for every claim, pain lines included. The lead measure is said once in the walks, at the end of the one-deal walk; every main walk ends "<mechanism> Target, not measured in a prototype: <measure>."
- **Data version 15** (`seed.9.ts`, `enrichPhase9`).
- **Tests**: `tests/domain9a.test.ts`, `domain9b.test.ts`, `domain9c.test.ts`, `domain9m.test.ts` (the merge pass).
- **Trace**: the run 9 trace is added separately. `src/trace/features.8.ts` still says split and cap corrections are not built; that was true of run 8 and is not true now.

## Polish: Home and the polished view (2026-11-16, branch `polish/home` from `lab/9`)
Plain polish work, not a lab run: no cards, judge or critics, because it changes layout and display, not what the product claims.
- **Home** (`src/routes/index.tsx`, `src/features/home/HomeRail.tsx`): the main column is work (one **Needs you** card that merges attention, next-on-your-deals and the AI rows; then start-the-file flags, the banner and the role's lists); the right rail is glance items in this order: quick links (six tiles then "Show all"), cap, production, coming up, brokerage notices, Get started. Nothing is listed twice. Get started absorbs the "add a way back in" prompt; a day-one brokerage gets it at the top of the main column instead. Walk anchors (`cap`, `production`, `start-flags`) and test ids were kept.
- **Banner photos** (`src/features/home/bannerPhotos.ts`): free stock photos loaded by link (needs internet), keyed by seeded banner id, with the drawn image underneath as the fallback.
- **Polished view** (`src/lib/polish.ts`, switch in the Demo panel): display only. Hides `BrokerOSTag`, `TraceTag`, chips whose text matches `TEAM_CHIP` (Hypothesis, Simulated, Stand-in data, On by default, Not built, Pricing not set, ...), anything marked `data-proto`, and the Prototype nav section; shows a "Prototype" mark in the top bar (`data-polished-only`). Kept outside the store so a walk reset does not undo it. **Dan chose to hide the honesty labels too: only use it when presenting and saying what is simulated.** Only Home has been gone through line by line; other pages still have "simulated" and "not built" inside sentences. To hide a note on another page, add `data-proto` to it.
- **Aspen** (2026-11-16, matched to Cloud CMA `cloud_cma_app` with `@lonewolf/aihub-chat` 0.4.2, and Broker Metrics `lumina/chat`): no rail widget and no nav item. An "Ask Aspen" tab on the right edge, halfway down (hidden while open; a dot means a minimized chat), plus a sparkle button in the top bar (open / minimize / restore). The chat is a full-height panel docked right: on wide screens the page gives up 400 px; below 1024 px it covers the page behind a scrim. Minimize keeps the chat, close ends it (it goes to Chat history). State lives in `AspenPanel.tsx`, outside the domain store, saved in this browser; a reload brings an open chat back minimized. Not connected: every message gets a fixed reply saying so. The Aspen mark (`AspenMark.tsx`) is copied from Broker Metrics.
