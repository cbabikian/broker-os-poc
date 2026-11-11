/**
 * Question cards for phase 6 (lab run `6`, track v6-access): who can do what. Written on 2026-11-11 BEFORE any
 * evidence was opened for this phase through the read log (build rule 1); session `lab-6`.
 *
 * Written from, and only from: Dan's ask of 2026-11-11 (products per person instead of per role, permissions and
 * scope, secondary offices, office / role / product management "the way that's best for the user", team
 * management); his answers the same day (decisions D14-D18: editions, Broker Pro / Broker OS, the office-move
 * rule, teams and assistants as a scope of people); the capability check of platform-api release_latest
 * @720c3bb in products/broker-os/poc-v6/6-brief.md (code grounds capability only); phase 5 as built.
 *
 * Disclosure: the builder writing these cards had read the email escalation digest during ingestion the same day
 * (before this run). Four decisions were shaped by that reading, not by Dan alone, and say so in `inspired`
 * (EMAIL): office-management (files never go to a person nobody chose), access-source, team-delegation
 * (delegation) and why-access. They need judged citations like any other card; if the citations don't hold,
 * they are design choices.
 */
import type { CardEntry } from "./cards";

const SEG6 =
  "Brokerages and AOR/MLS member-benefit clients in the US and Canada on TransactionDesk / zipForms / Transact moving to Broker OS: managing brokers, office managers, association staff, agents, TCs and assistants";

export const CARDS_6: Record<string, CardEntry> = {
  "edition-access": {
    card: {
      userJob:
        "Broker, office manager or association staff working out what a person can do and why it differs between people",
      product:
        "Platform editions and entitlements (member benefit agent edition, Broker Lite / Edition, Broker Pro inside Broker OS)",
      segment: SEG6,
      decision:
        "Show on every person which edition gives them what (agent edition: own transactions only; Broker Lite / Edition: offices and transfers; Broker Pro, included in Broker OS: own users, roles, products, teams), with the role applied on top, so access differences are explained by edition first and role second",
      claimType: "workflow",
      wouldChangeMind:
        "Customers already understand what each edition gives them, or editions are not where access confusion comes from",
    },
    inspired: ["DAN"],
  },
  "office-management": {
    card: {
      userJob:
        "Managing broker or office manager setting up offices and moving agents between them",
      product: "Platform offices and user office membership (Broker Edition and up)",
      segment: SEG6,
      decision:
        "Offices are listed and edited in one place; a person has one primary office and any number of secondary offices, visible on their profile and the office roster; a move follows the edition's rule (Broker Edition: the office keeps the files and the agent gets an archive; Broker Lite: the agent keeps them and the office gets an archive), is previewed before it is saved, and never sends files to a person nobody chose",
      claimType: "workflow",
      wouldChangeMind:
        "Office moves and secondary offices cause no support load, or brokers want files to follow the agent on Broker Edition",
    },
    inspired: ["DAN", "EMAIL"],
  },
  "role-scope": {
    card: {
      userJob:
        "Managing broker at a Broker Pro brokerage deciding what staff and agents may do and over whom",
      product: "Platform roles and permissions (Broker Pro / Broker OS)",
      segment: SEG6,
      decision:
        "A few locked role templates plus custom roles; every permission has a scope a person can read (own, named people, selected offices, all offices) and every role has a plain-language preview of what it can see and do",
      claimType: "workflow",
      wouldChangeMind:
        "Brokers configure roles today without help, or office-level scope covers every real case (no need for people scope)",
    },
    inspired: ["DAN", "PLATCODE"],
    claim: { PLATCODE: "capability" },
  },
  "person-products": {
    card: {
      userJob:
        "Broker giving agents the products they pay for, where two agents in the same role need different products",
      product: "Platform licences and seats",
      segment: SEG6,
      decision:
        "Products are assigned to people from the client's licences with seats shown; a role carries default products and any person can have more or fewer without changing the role, so no role is duplicated to vary products",
      claimType: "workflow",
      wouldChangeMind:
        "Customers are fine giving products by role, or products per person creates more seat-billing confusion than it removes",
    },
    inspired: ["DAN", "PLATCODE"],
    claim: { PLATCODE: "capability" },
  },
  "access-source": {
    card: {
      userJob:
        "Broker or association staff finding out why a person has (or lost) a role, office or product, and fixing it so it stays fixed",
      product: "Platform roster sync and user access",
      segment: SEG6,
      decision:
        "Every edition, role, office and product on a person shows whether the membership feed, an upgrade or a named person set it; a person's change can be locked so the next feed sync does not undo it",
      claimType: "workflow",
      wouldChangeMind:
        "Feed-derived access is rarely wrong, or locking against the feed causes stale access that outlives a real membership change",
    },
    inspired: ["DAN", "EMAIL"],
  },
  "team-delegation": {
    card: {
      userJob:
        "Team lead, TC or personal assistant working on other agents' transactions, and the broker who allows it",
      product: "Platform teams and delegated access",
      segment: SEG6,
      decision:
        "A team is a lead plus members; a TC or assistant works for named agents with an explicit grant each agent and the broker can see; team and delegation are a scope of people, not of offices or the client, and replace shared logins",
      claimType: "workflow",
      wouldChangeMind:
        "Assistants and TCs work fine with today's share groups and TC ability, or brokers want team access by office",
    },
    inspired: ["DAN", "EMAIL"],
  },
  "upgrade-broker-os": {
    card: {
      userJob:
        "Broker on a grandfathered Broker Edition / Lite member benefit moving the brokerage to Broker OS, and the agents who must keep working through it",
      product:
        "Platform client upgrade (association member benefit → the brokerage's own Broker OS client)",
      segment: SEG6,
      decision:
        "One step from the association member benefit to the brokerage's own Broker OS client (which includes Broker Pro): people keep their sign-in, nobody gets a second account, anyone already set up is matched instead of duplicated, and each person's before / after is shown before the upgrade runs",
      claimType: "workflow",
      wouldChangeMind:
        "Upgrades already go smoothly, or brokers prefer a fresh client and re-inviting people",
    },
    inspired: ["DAN"],
  },
  "why-access": {
    card: {
      userJob:
        "Broker, office manager or association staff answering 'why can this person see that transaction?' (or why not)",
      product: "Platform access explanation",
      segment: SEG6,
      decision:
        "One answer computed from the same rules the app uses, on the person and on a transaction: edition, role and scope, office membership, team or delegation, and where each came from",
      claimType: "workflow",
      wouldChangeMind:
        "Staff never need to ask why someone can see a file, or the answer can't be made simpler than the settings themselves",
    },
    inspired: ["DAN", "EMAIL"],
  },
};

export const FEATURE_IDS_6 = Object.keys(CARDS_6);
