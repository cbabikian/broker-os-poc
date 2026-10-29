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
  Office Reports. Mark Broker OS-only UI with `<BrokerOSTag />`.
- **Back Office**: system of record for money. Funding/CDA figures are read-only mocks here.
- **AI review**: separate charged add-on (license `aiReview`), suggestions only.

## Code layout
- `src/domain/` — the single model. `types.ts`, `seed.ts` (deterministic demo data, fixed
  "now" Oct 28 2026), `rules.tx.ts` (generated from Workspace TX profiles; do not hand-edit),
  `requirements.ts` (requirement states + submit gate), `actions.ts` (all writes),
  `permissions.ts` (`can(actor, action)` — never inline role checks), `queue.ts`, `store.ts`
  (one store, localStorage key `brokeros-poc-v1`), `format.ts`.
- `src/components/kit/` — page kit and the one status vocabulary (chips, lanes, stages,
  DealLink). Build every page from these.
- `src/components/foundation/` — shell: SideNav (Helix order), TopBar, DemoPanel, Aspen.
- `src/features/transaction/` — RequirementList, SubmissionWizard, AmendmentDialog.
- `src/routes/` — `/`, `/tasks`, `/calendar`, `/transactions`, `/transactions/$txId`,
  `/reviews`, `/reviews/$txId`, `/checklists`, `/funding`, `/notices`, `/reports`,
  `/p/$` (placeholders, titles in `src/lib/navPages.ts`).

## Conventions
- Pages render client-side only (`defaultSsr: false` in `src/start.ts`) because demo state
  lives in localStorage.
- Every write goes through `domain/actions.ts`; every permission through `can()`.
- Persona, ownership, licenses and settings switch in the Demo panel (top bar).
- Checks: `npx tsc --noEmit`, `npm run build`.
