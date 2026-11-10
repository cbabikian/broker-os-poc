/**
 * Phase 5: scripted onboarding walks for /scenarios. Each says whether it shows today's behaviour kept, changed, or
 * something the Platform does not have yet (critic P16), and what should happen. tests/relevance5.test.ts checks the
 * starts point at seeded records.
 */
import type { LwaSearch } from "./LwaFlow";

export type OnbTag = "Changed" | "New platform work" | "Today, kept";
export interface OnbScenario {
  id: string;
  feature: string;
  title: string;
  tag: OnbTag;
  /** Persona to switch to (in-app walks). Sign-in walks start signed out. */
  persona?: string;
  /** Sign in as this seeded account before starting (the "already signed in as someone else" walk). */
  signInAs?: string;
  start: { to: "/lwa"; search: LwaSearch } | { to: "/users"; search?: { tab?: string } } | { to: "/transactions" } | { to: "/" } | { to: "/account" };
  steps: string[];
  expect: string;
  today: string;
}

export const ONB_SCENARIOS: OnbScenario[] = [
  {
    id: "admin-setup",
    feature: "user-setup-invite",
    title: "Melissa adds a person and sees who is stuck",
    tag: "Changed",
    persona: "melissa",
    start: { to: "/users" },
    steps: [
      "Users opens on 'Stuck': five people, each with the reason and one button.",
      "Add a person on the left: name, email, role, office. Leave 'Send the invitation now' on.",
      "Open 'On the way': the new person is there with the date the link stops working.",
      "Send Noah's invitation (he was added and never invited). Send Dee's again (expired).",
      "Switch persona to Grace (office manager, San Antonio): she can only add people to her office, up to her own role.",
    ],
    expect: "Every stuck person has a reason and one action. Grace cannot create a managing broker or touch Austin.",
    today: "Users and invitations exist; nothing shows who never made it in or why.",
  },
  {
    id: "inv-existing",
    feature: "invite-landing",
    title: "Invited, already has an account (Riley)",
    tag: "Changed",
    start: { to: "/lwa", search: { flow: "invite", i: "inv-riley", t: "tok-riley" } },
    steps: [
      "The link opens on 'Connect your existing account': who invited her, as what, and that nothing new is created.",
      "Sign in with the password, or 'Send me a code first' and read the code in the prototype inbox.",
      "She lands on 'You're connected', with one optional step to add a way back in.",
      "Take me in: the switcher shows View all, Summit, Personal, and Lakeside Realty as 'no longer a member'.",
    ],
    expect: "One screen, one action, no account created, and her former brokerage stays visible instead of vanishing.",
    today: "The link pre-fills the email on the sign-in page with no explanation of what is happening.",
  },
  {
    id: "inv-new",
    feature: "invite-landing",
    title: "Invited, no account yet (Sam)",
    tag: "Changed",
    start: { to: "/lwa", search: { flow: "invite", i: "inv-sam", t: "tok-sam" } },
    steps: [
      "The link opens straight on 'Create your account': name filled in, email locked 'from your invitation'.",
      "Choose a password. Create account.",
      "Add a way back in (mobile or personal email, verified by a code), or skip it.",
      "Take me in: Sam is a Transaction Coordinator in Austin.",
    ],
    expect: "No sign-in page first, no 'do you have an account?' question. Steps to in: 2.",
    today: "The link lands on sign-in; the person has to find 'sign up' and retype the invited email exactly.",
  },
  {
    id: "inv-other",
    feature: "invite-landing",
    title: "Invited while signed in as a different account",
    tag: "New platform work",
    signInAs: "harper.lin@mailbox.example",
    start: { to: "/lwa", search: { flow: "invite", i: "inv-sam", t: "tok-sam" } },
    steps: [
      "Harper is signed in. She opens the invitation that was sent to Sam's address.",
      "The screen says which account is signed in and which address was invited. She is still signed in.",
      "Accept with her account: a code goes to the invited address (read it in the inbox), so only someone who can read that mailbox can do this.",
      "Or choose 'Create an account for sam.ortiz… instead'.",
    ],
    expect: "Nobody is signed out silently. Accepting with another account needs the invited mailbox, and the record says which account accepted.",
    today: "A session that doesn't match the invited email is logged out without a message.",
  },
  {
    id: "inv-expired",
    feature: "invite-landing",
    title: "The invitation expired (Dee)",
    tag: "New platform work",
    start: { to: "/lwa", search: { flow: "invite", i: "inv-dee", t: "tok-dee" } },
    steps: [
      "The link says it ran out after 14 days and offers 'Ask for a new invitation'.",
      "One tap. Melissa is told (see the inbox) and Dee shows under Stuck with 'asked for a new one'.",
      "As Melissa on Users: 'Send again'. The old link now says a newer one was sent.",
    ],
    expect: "A dead link always has a next step, and the admin learns about it without a support case.",
    today: "Invitations expire after 14 days; the person sees an error and has to find someone to ask.",
  },
  {
    id: "sso-new",
    feature: "sso-auto-create",
    title: "SSO, new to Lone Wolf: the account is just set up (Taylor)",
    tag: "Today, kept",
    start: { to: "/lwa", search: { flow: "sso", idp: "idp-northline", p: "nl-new" } },
    steps: [
      "Taylor signs in at Northline (simulated) and arrives at Lone Wolf.",
      "'Getting things ready' runs three checks. No form, no password, no invitation.",
      "'You're in', with the optional backup step: this is a franchise-run address.",
      "Account → Ways to sign in shows Northline, 'account created from this sign-in'.",
    ],
    expect: "Zero fields. New: only addresses on the domains Summit set for Northline are created this way.",
    today: "Auto-create exists (CREATE_AND_LINK); it is not limited by domain and never asks for a backup.",
  },
  {
    id: "sso-existing",
    feature: "sso-auto-create",
    title: "SSO, account already exists: confirm before anything is linked (Morgan)",
    tag: "New platform work",
    start: { to: "/lwa", search: { flow: "sso", idp: "idp-northline", p: "nl-existing" } },
    steps: [
      "Morgan already has a Lone Wolf Account that also belongs to another client.",
      "'Connect your existing account' explains why: Northline vouched for who he is, not for this account.",
      "Password works. A code to his Northline mailbox is not offered (Northline runs that mailbox); a code to his backup contact is.",
      "'This isn't my account' handles a reassigned mailbox: the earlier holder keeps their account under their backup address.",
    ],
    expect: "Nothing is connected until he proves the account is his. A provider cannot pull an existing account into its organisation.",
    today: "A verified email match links silently.",
  },
  {
    id: "mig-first",
    feature: "migration-auto-create",
    title: "First sign-in from TransactionDesk (Casey)",
    tag: "Changed",
    start: { to: "/lwa", search: { flow: "sso", idp: "idp-td", p: "td-casey" } },
    steps: [
      "Casey was brought over with her brokerage. She opens TransactionDesk as she always has.",
      "'Getting things ready', then 'You're in'. Her account was made just now from her verified legacy email.",
      "As Melissa: Users → Brought over shows Casey 'In' and the others with what each needs.",
    ],
    expect: "No invitation email, no claim-your-account step, no password to invent.",
    today: "Migrations create accounts up front and email each person a link to claim it.",
  },
  {
    id: "mig-shared",
    feature: "migration-auto-create",
    title: "Two people on one legacy address (Pat and Lee)",
    tag: "New platform work",
    start: { to: "/lwa", search: { flow: "sso", idp: "idp-td", p: "td-pat" } },
    steps: [
      "Pat signs in from TransactionDesk with the front-desk address she shares with Lee.",
      "She is told what is wrong and who can fix it, and can still sign in with an account of her own.",
      "As Melissa: Users → Stuck → type Pat's own email → 'Save and invite'.",
    ],
    expect: "One account is never created for two people; the admin sees the exception before the person hits it.",
    today: "Unknown how shared addresses are handled in a migration: check one real batch.",
  },
  {
    id: "signup",
    feature: "self-signup",
    title: "Sign up with just an email",
    tag: "Changed",
    start: { to: "/lwa", search: { flow: "signup" } },
    steps: [
      "Type any new address (use one ending in .example). A code arrives in the inbox.",
      "Enter it: the create form, email locked 'confirmed just now'.",
      "Try again with riley.chen@mailbox.example: the same screens, and the code signs her in instead.",
    ],
    expect: "The same answer for every address; the person never has to know whether an account exists.",
    today: "Sign in and sign up are separate choices on the login page.",
  },
  {
    id: "recovery",
    feature: "recovery-contact",
    title: "Jordan adds a way back in, then loses his work email",
    tag: "New platform work",
    persona: "jordan",
    start: { to: "/" },
    steps: [
      "Home shows one line: Jordan signs in with a Summit address and has no backup.",
      "Add a way back in → personal email → code. It is saved, usable in 7 days, and his sign-in address is told.",
      "Sign out (top right). 'Can't get into your email?' → his Summit address → nothing arrives yet (7-day wait).",
      "Advance the identity clock +7d in the inbox panel and try again: the code goes to his personal address and he is back in.",
    ],
    expect: "A work address being switched off no longer costs the person their account. A stolen session can't swap the backup and walk in.",
    today: "The account has one email and no phone; changing it is a support case.",
  },
  {
    id: "view-all",
    feature: "client-view-all",
    title: "View all: nothing disappears when you switch client",
    tag: "Changed",
    persona: "jordan",
    start: { to: "/transactions" },
    steps: [
      "Transactions opens on View all: Jordan's Summit deals and the two he made under his own account, each marked.",
      "Use the switcher (top of the side nav) to pick Summit Realty Group: the list says 2 more are in Personal, with 'View all'.",
      "Pick Personal: only his two, and the line says how many are in Summit.",
      "Switch persona to Melissa: she never sees Jordan's personal deals, in any view.",
    ],
    expect: "The person always knows which client they are looking at and how to see the rest.",
    today: "The shell opens inside one client; work owned by the other one is simply not there.",
  },
];
