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
- AI review runs only when a reviewer asks and is shown as a paid add-on.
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

## Tests
`npm test` runs `tests/domain.test.ts` (vitest) against `src/domain`. Every critic finding that
was fixed in the domain gets a regression test there.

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
