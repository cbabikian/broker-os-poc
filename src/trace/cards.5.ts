/**
 * Question cards for phase 5 (lab run `5`, track v5-onboarding): getting actual users in. Written on 2026-11-09
 * BEFORE any customer evidence was opened for this phase (build rule 1); session `lab-5`.
 *
 * What these cards are written from, and nothing else:
 *  - Dan's ask of 2026-11-09 (three flows: an admin sets a user up and the invite goes out; a user coming over from
 *    TransactionDesk / zipForms / Workspace / SSO is auto-created; a user signs up) and his four ideals;
 *  - the v2 prototype Dan attached ("LWA Onboarding v2: Detect, don't ask");
 *  - the capability check of 2026-11-09 against authentication-api / platform-api / platform-ui release_latest
 *    (code grounds capability only: what exists today, never that anyone needs it changed);
 *  - Dan's statement that auto-create and the client switcher were reported to him by AOR/MLS staff at launch and
 *    show in the feedback tables and brokerage escalations. That is testimony (its own origin) until the logged
 *    reads find it in the evidence.
 * Product boundary: Platform (Lone Wolf Account, Platform users, clients) surfaced in the Foundation shell. Broker OS
 * only supplies the brokerage the demo invites people into.
 */
import type { CardEntry } from "./cards";

const SEG5 =
  "Lone Wolf Account holders in the US and Canada: agents, brokerage admins and AOR/MLS member-benefit users on TransactionDesk / zipForms / Workspace / Transact";

export const CARDS_5: Record<string, CardEntry> = {
  "user-setup-invite": {
    card: {
      userJob: "Brokerage admin adding a person: role, office, what they may do, and getting them an invitation that works",
      product: "Platform users and invitations (Foundation Users page)",
      segment: SEG5,
      decision:
        "One Users page where the admin adds a person with a role and office(s), sees what the role allows, sends the invite, and sees where each person is stuck (no email, invited and unopened, invite expired) with one action to fix it",
      claimType: "workflow",
      wouldChangeMind: "Admins already get every user in without help, or the people who get stuck are stuck somewhere other than the invitation",
    },
    inspired: ["DAN"],
  },
  "invite-landing": {
    card: {
      userJob: "Invited person clicking the link in the invitation email for the first time",
      product: "Lone Wolf Account sign-in and invitation acceptance (platform-ui)",
      segment: SEG5,
      decision:
        "The invitation link detects the state instead of asking: no Lone Wolf Account → the create-account screen with the email filled in; an account exists → a screen that says what is happening, then sign-in; already signed in as that account → accept in one step; signed in as someone else → say so and offer to switch, never a silent sign-out",
      claimType: "workflow",
      wouldChangeMind: "Invited people reach the product without help today, or the failures are in email delivery rather than on the landing page",
    },
    inspired: ["DAN"],
  },
  "self-signup": {
    card: {
      userJob: "Person creating a Lone Wolf Account on their own, with no invitation in hand",
      product: "Lone Wolf Account sign-up",
      segment: SEG5,
      decision:
        "Sign-up checks the email first: an existing account goes to sign-in instead of a duplicate, a waiting invitation is offered right after the account is created, and otherwise the person lands in their own personal client",
      claimType: "workflow",
      wouldChangeMind: "Duplicate accounts and missed invitations are rare, or self sign-up is not a path real users take",
    },
    inspired: ["DAN"],
    designChoiceExpected: true,
  },
  "recovery-contact": {
    card: {
      userJob: "Agent whose Lone Wolf Account is on a brokerage email and who changes brokerages",
      product: "Lone Wolf Account profile and recovery",
      segment: SEG5,
      decision:
        "Ask once for a backup contact (mobile number and / or personal email) at account creation and at the first sign-in after connecting, keep asking gently until one is verified, and let the person move the account to a new email using it",
      claimType: "workflow",
      wouldChangeMind: "People who lose a work inbox get their account back without support, or agents refuse to give a personal contact",
    },
    inspired: ["DAN"],
  },
  "sso-auto-create": {
    card: {
      userJob: "Member or agent arriving through single sign-on from their brokerage, franchise or association for the first time",
      product: "Lone Wolf Account SSO (identity providers, auto-provisioning)",
      segment: SEG5,
      decision:
        "Where the identity provider has auto-create on, set the account up without a form; where a Lone Wolf Account already exists on that email, ask the person to prove it is theirs (a code or their password) before linking, so a provider cannot attach itself to someone's account",
      claimType: "workflow",
      wouldChangeMind: "First-time SSO users get in without help today, or the confirmation step produces more support contacts than the silent link prevents",
    },
    inspired: ["DAN"],
  },
  "migration-auto-create": {
    card: {
      userJob: "Agent moved from TransactionDesk / zipForms / Workspace onto the platform, signing in the way they always have; and the admin watching the move",
      product: "Platform client sync and Lone Wolf Account auto-provisioning (system identity providers)",
      segment: SEG5,
      decision:
        "People brought over from TransactionDesk, zipForms or Workspace get their Lone Wolf Account created at their first sign-in from the old product, with no invitation to find; the admin sees per person whether the account was created, linked to an existing one, or needs something from them",
      claimType: "workflow",
      wouldChangeMind: "Migrated users find and accept invitations without trouble, or auto-created accounts cause more confusion than the invitation did",
    },
    inspired: ["DAN"],
  },
  "client-view-all": {
    card: {
      userJob: "Agent with a personal or member-benefit account whose broker has bought a brokerage account, looking for their transactions",
      product: "Foundation shell: ownership (client) switcher and transaction lists",
      segment: SEG5,
      decision:
        "Replace the single-owner switcher with 'View all' as the default plus the person's clients: every transaction they can see is listed whichever client owns it, each row says which client it belongs to, and choosing a client narrows the list instead of hiding the rest behind a switch",
      claimType: "workflow",
      wouldChangeMind: "People understand the ownership switch and find their files, or mixing clients in one list causes work to be filed under the wrong owner",
    },
    inspired: ["DAN"],
  },
};

export const FEATURE_IDS_5 = Object.keys(CARDS_5);
