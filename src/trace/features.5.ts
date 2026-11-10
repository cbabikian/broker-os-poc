/**
 * Phase 5 trace (lab run `5`, 2026-11-09): getting actual users in. Same process as 4a–4c: cards.5.ts committed
 * before any evidence was opened (ea1e4b7); every source opened through read_log.py (session lab-5); verbatim
 * excerpts stay in the intelligence layer (learning/relevance/runs/lab-5/excerpts.json, git-ignored); every citation
 * judged by the two-pass judge (fresh subagents); citations.lab-5.gen.ts and retrieval.lab-5.gen.ts are generated.
 * Statuses come from relevance.ts, not from here.
 *
 * Capability evidence is from authentication-api, platform-api and platform-ui at release_latest (read 2026-11-09):
 * code grounds what exists today, never that anyone needs it changed.
 */
import { CARDS_5 } from "./cards.5";
import { CITATIONS_LAB_5 } from "./citations.lab-5.gen";
import { RETRIEVAL_LAB_5 } from "./retrieval.lab-5.gen";
import { applyRelevance } from "./relevance";
import type { Citation, FeatureTrace } from "./types";

type Meta = Omit<FeatureTrace, "evidence" | "against" | "card" | "retrieval" | "status"> & { status?: never };
const SIM =
  "Simulated identity: no real Auth0 tenant, identity provider, mailbox or SMS is called. Accounts, invitations, codes and provider sign-ins are fictional records in the browser; messages go to a prototype inbox.";
const common = { phase: 5 as const, traceRun: "lab-5" as const, area: "Platform" as const, decisions: [] as string[], simulated: SIM, sinceV1: "New in phase 5.", sinceP3: "New in phase 5." };

const META: Meta[] = [
  {
    ...common,
    id: "user-setup-invite",
    title: "Set a person up: role, offices, invitation, and who is stuck",
    route: "/users as Melissa (broker) or Grace (office manager)",
    capabilities: ["ops.roster_hr"],
    why: "One page where the admin adds a person with a role and office, sends one invitation that works whether or not the person already has a Lone Wolf Account, and sees who has not made it in and why (never invited, invited and unopened, expired, needs the admin) with the one action that fixes it. An office manager sets up their own office and never a role above their own; the only managing broker can't be removed. The page deliberately does not tell the admin whether an address already has an account.",
    build: [
      { need: "Create a Platform user with role and office, and invite", cls: "reuse", evidence: "platform-api release_latest: InvitationService.create; statuses P / I / A / D / IE; client setting autoInviteUsers." },
      { need: "14-day invitation expiry", cls: "reuse", evidence: "platform-api release_latest: ExpiredInvitationScheduler." },
      { need: "Who is stuck and why, with one fix", cls: "build", evidence: "No funnel view found in platform-ui; derived here from user status + invitation state (domain/lwa.ts userStage, stuckReason)." },
      { need: "Role and office limits on who may grant what", cls: "unknown", evidence: "Not verified in platform-api: the prototype enforces 'no role above your own, your offices only' in domain/actions.lwa.ts. Check against the real permission model." },
    ],
    validate: "No invitation-funnel data was found (how many invitations are never opened or expire). Pull it from Platform before sizing the 'stuck' view.",
  },
  {
    ...common,
    id: "invite-landing",
    title: "The invitation link detects what you need (detect, don't ask)",
    route: "/scenarios → Onboarding → the four invitation walks; or /users → 'Open copied link'",
    capabilities: ["plat.sso"],
    why: "The link works out the person's situation instead of asking. Account exists and signed out: a sign-in screen that says who invited them and that there is nothing new to create. Signed in as the invited account: one tap to connect. Signed in as a different account: they stay signed in and choose (today they are silently signed out). No account: straight to the create form with the email filled in. Expired or withdrawn: ask for a new one in one tap. Departure from the earlier v2 proposal: no one-tap connect without a session; the emailed link proves the inbox, a copied link needs a code.",
    build: [
      { need: "Invitation link that knows whether an account exists", cls: "extend", evidence: "platform-api release_latest InvitationService.create: existsByEmailAddress → link with e= and e_lenient vs plain. The landing does not use it to choose sign-in vs create." },
      { need: "Land on sign-in or create by detection", cls: "build", evidence: "platform-ui release_latest BasePage.tsx: no screen_hint passed on an invitation; ConfirmInvitation.tsx handles the signed-in case only." },
      { need: "Keep a different signed-in account signed in", cls: "build", evidence: "platform-ui release_latest BasePage.tsx: a session that doesn't match the invited email is logged out without a message." },
      { need: "Mail token so the emailed link proves the inbox", cls: "build", evidence: "Not present today; added after the plan critic (P1): a copied link must not create a verified account." },
    ],
    validate: "Grounded on the product director's testimony only: no invitation-landing data was found. Measure today's drop-off between invitation sent and accepted before building.",
  },
  {
    ...common,
    id: "self-signup",
    title: "Sign up starts with the email, not with a choice",
    route: "/scenarios → Onboarding → 'Sign up with just an email'",
    capabilities: ["plat.sso"],
    designChoice: "No customer source was found on self sign-up; the flow is a design choice that follows from the other six (one way in, by detection). Stated in the card before evidence was read.",
    why: "The person types an email and gets a code. If the address already has an account the code signs them in; if not, they create one. They never have to know which, and the answer on screen is the same for every address. A pending invitation for that address is offered after the code, never before.",
    build: [
      { need: "Email-first entry with a code", cls: "extend", evidence: "Auth0 universal login is the entry today (sign in / sign up as separate choices); passwordless email is an Auth0 capability, not verified as enabled for the tenant." },
      { need: "Offer a pending invitation after sign-up", cls: "build", evidence: "Not found in platform-ui." },
    ],
    validate: "Does anyone sign up without an invitation or a legacy sign-in today, and how many? If almost nobody, this is the lowest priority of the seven.",
  },
  {
    ...common,
    id: "recovery-contact",
    title: "A way back in: backup email or phone on the person's own account",
    route: "Home as Jordan (nudge) → /account; and the 'Add a way back in' step after every create / connect",
    capabilities: ["plat.sso"],
    why: "An account whose only address is a work mailbox is lost when the person changes brokerages. Every create and connect screen ends with one optional step to add a personal email or a mobile, verified by a code; Home nudges people who sign in with a work address; deactivating a membership tells the person while the mailbox still works. Guard rails from the plan critic: a later change needs a proven session, is announced to the sign-in address and can't be used to recover for 7 days; moving the sign-in email waits 7 days and the old address can cancel.",
    build: [
      { need: "Second email / phone on the Lone Wolf Account", cls: "build", evidence: "authentication-api release_latest: the account has one email and no phone." },
      { need: "User-initiated change of sign-in email", cls: "build", evidence: "Not found in authentication-api or platform-ui release_latest: support does it today." },
      { need: "Recovery by code to the backup", cls: "build", evidence: "Not present. Support-assisted recovery is a labelled stub in the prototype." },
    ],
    validate: "Phone as a factor needs a decision on SMS cost and SIM-swap risk; the 7-day waits are a starting number, not a tested one.",
  },
  {
    ...common,
    id: "sso-auto-create",
    title: "SSO sets the account up; an existing account is confirmed, never taken",
    route: "/users → Sign-in providers; /scenarios → Onboarding → the two Northline walks",
    capabilities: ["plat.sso"],
    why: "A person arriving from an organisation's provider with auto-create on gets an account and membership with no form, password or invitation, limited to the email domains that organisation claimed. If a Lone Wolf Account already exists on the address, nothing is connected until the person proves it is theirs: the provider vouched for who they are, not for the account, which may reach other clients and their own transactions. A code to a mailbox the organisation runs is not accepted as that proof when the account has other clients. A provider-vouched session reaches that client only until the person steps up. Outside providers have no setting to skip the confirmation.",
    build: [
      { need: "Auto-create and link on SSO", cls: "reuse", evidence: "authentication-api release_latest POST /v1/sso/process: CREATE_AND_LINK (default), CREATE_ONLY, LINK_ONLY." },
      { need: "Confirm before linking to an existing account", cls: "extend", evidence: "Today CREATE_AND_LINK links silently on a verified email match (lwaEmailMatch). A pending SSO link and platform-ui ConnectSSOModal exist and could carry the confirmation." },
      { need: "Domain scope per provider; client-scoped session until step-up", cls: "build", evidence: "Not found. Added after the plan critic (P2, P3)." },
    ],
    validate: "Auto-create is evidenced (support and feedback volume). Confirm-before-link rests on the product director's reasoning alone: no customer source says silent linking has hurt anyone. Security review should own that call.",
    proposed: "For Lone Wolf's own legacy sign-ins (TransactionDesk, zipForms) the prototype offers 'connect automatically when the legacy email was verified' as an option, default off. Whether that is safe enough is an open question for Dan and security.",
  },
  {
    ...common,
    id: "migration-auto-create",
    title: "People brought over from a legacy product need no invitation",
    route: "/users → Brought over; /scenarios → Onboarding → 'First sign-in from TransactionDesk'",
    capabilities: ["plat.sso"],
    why: "When a brokerage or association moves to the platform its people are copied over with role and office, and the Lone Wolf Account is made the first time each one signs in from the legacy product: no invitation, no password to invent, no claim-your-account step. The exceptions are named for the admin instead of failing at sign-in: an address never verified at source (one code), an address two people share (the admin gives each their own), the same person in two legacy products (merged into one user).",
    build: [
      { need: "Create the account at first legacy sign-in", cls: "extend", evidence: "authentication-api release_latest POST /v1/sso/process with a system provider; today's migrations also create accounts up front and email a claim link (the step this removes)." },
      { need: "Exception list for the admin", cls: "build", evidence: "Not found. Derived in domain/lwa.ts migrationRows." },
    ],
    validate: "Shared addresses and unverified legacy emails: count them in one real migration batch before promising 'no invitation for anyone'.",
  },
  {
    ...common,
    id: "client-view-all",
    title: "View all, then the clients (the switcher no longer hides work)",
    route: "Side nav switcher as Jordan; /transactions under View all, Summit, Personal; /account → Your clients",
    capabilities: ["plat.all_in_one"],
    why: "The shell used to open inside one client, so a transaction made under the person's own account vanished when the brokerage's client was selected, and the other way round. It now opens on View all: every transaction the person can see, each marked with the client that owns it. Choosing one client still works, and then the list says how many more are elsewhere with one click back. A client the person no longer belongs to stays listed with the date. The brokerage's rules never apply to a personal deal and brokerage staff never see one.",
    build: [
      { need: "Client switcher", cls: "reuse", evidence: "platform-ui client dropdown (one client in view at a time)." },
      { need: "A cross-client transaction list", cls: "unknown", evidence: "Not verified: Transact queries are scoped to one client. Whether a merged list is a new query or a fan-out is an engineering question." },
      { need: "'N more elsewhere' count and former-membership row", cls: "build", evidence: "Not found." },
    ],
    validate: "The feedback rows about missing transactions mostly can't be told apart from the TransactionDesk → Transact product switch. Ask support to tag ten recent 'my transaction is gone' cases by cause.",
  },
];

export const FEATURES_5: FeatureTrace[] = META.map((m): FeatureTrace => {
  const e = CARDS_5[m.id];
  const cits = CITATIONS_LAB_5[m.id] ?? { evidence: [], against: [] };
  const claim = (c: Citation): Citation => {
    const t = e?.claim?.[c.source];
    return !c.claimType && t ? { ...c, claimType: t } : c;
  };
  const f: FeatureTrace = {
    ...m,
    status: "partial",
    evidence: cits.evidence.map(claim),
    ...(cits.against.length ? { against: cits.against.map(claim) } : {}),
    ...(e ? { card: e.card } : {}),
    retrieval: RETRIEVAL_LAB_5[m.id] ?? [],
  };
  return applyRelevance(f);
});
