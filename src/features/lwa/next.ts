/**
 * Dead ends = 0 (phase 5 measure): for every branch a resolver can return, what the person can do next. The screens
 * in LwaFlow.tsx render these; tests/domain5.test.ts checks no branch is missing.
 */
import type { InviteBranch, SsoBranch } from "@/domain/lwa";

export const INVITE_NEXT: Record<InviteBranch["kind"], string> = {
  "not-found": "This link doesn't match an invitation. Sign in if you already have an account, or ask the person who invited you to send it again.",
  revoked: "This invitation was withdrawn. Ask for a new one and the person who invited you is told.",
  superseded: "A newer invitation was sent. Open the latest message from Summit Realty Group.",
  expired: "This invitation ran out after 14 days. Ask for a new one: one tap, and the person who invited you is told.",
  accepted: "This invitation was already used. Sign in to carry on.",
  deactivated: "This membership was turned off. Your Lone Wolf Account is still yours: sign in to reach your own transactions.",
  accept: "You're signed in as the invited account. Connect it in one step.",
  "signed-in-other": "You're signed in to a different account. Use it (we'll confirm with a code to the invited address) or switch accounts. You are not signed out.",
  "sign-in": "You already have a Lone Wolf Account on this address. Sign in and connect it. Nothing new to create.",
  "already-member": "This account is already part of Summit Realty Group. Go straight in.",
  create: "No account on this address yet: create it in one step, with the email filled in from the invitation.",
};

export const SSO_NEXT: Record<SsoBranch["kind"], string> = {
  "unknown-provider": "We don't recognise where this sign-in came from. Sign in with your email instead.",
  "signed-in": "Already connected: straight in.",
  blocked: "Something only an admin can fix is in the way. We say what it is and who can fix it.",
  "auto-create": "Your account is set up for you from your sign-in. No form, no password, no invitation.",
  "create-form": "Create your account in one step, with the email filled in from your sign-in.",
  "confirm-link": "An account already exists on this address. Confirm it's yours, then it is connected.",
  "auto-link": "Your verified legacy sign-in is connected to your existing account, and you are told by email.",
};
