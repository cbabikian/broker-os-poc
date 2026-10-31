# Broker OS POC

Rapid prototype of Broker OS inside the Foundation OS shell (Helix 3 nav). **Second pass,
Oct 31**, rebuilt against 50 Gong calls, two years of win/loss, support cases and the Back
Office / Workspace code scans. Fictional data throughout.

Run `npm install` then `npm run dev`. In the top bar:
- **First pass / Second pass** flips any screen to the frozen Oct 28 version (`/v1`).
- **Evidence** shows a tag on every traced feature; click one for its sources, decisions,
  capability check and what the AI critic said. `/trace` lists all of them.
- **Demo** switches persona (Jordan agent, Ava new agent, Farah newly activated agent, Priya
  compliance, Marcus and Grace office managers, Melissa broker), licences, block/warn, two-tier
  review, Back Office vs QuickBooks, scenario deals, and resets demo data.

See AGENTS.md for the architecture and the honesty rules.

---

Original prototype brief (Melissa, BrokerOS Home) follows for reference.

# Dan Copy - Broker OS 

We're building a prototype of "BrokerOS Home," the personalized landing dashboard inside a real estate brokerage platform called Foundation. Foundation is the existing, persistent application shell — its navigation, branding, and top-level chrome already exist as a product and are not up for redesign here. BrokerOS Home is a new experience that lives inside that shell: a personalized daily command center that helps an agent, broker, or administrator quickly answer "what needs my attention today, what's happening at my brokerage, and where do I need to go next." It combines urgent operational items (transactions, tasks, compliance), a brokerage social/community feed, events and training, local market context, and brokerage-controlled announcements — all summarized here and deep-linked into fuller Foundation modules rather than rebuilt from scratch. A separate AI layer called Aspen sits alongside this experience to help summarize and explain what's on the page, but it never replaces the dashboard itself. This prototype uses realistic but entirely fictional data: the user is Melissa Davis, a Senior Agent at a fictional brokerage called Summit Realty Group, working out of their Austin Central Office. We'll build this in a sequence of prompts, each adding one layer on top of the last — starting with the foundational shell below, which every later prompt must preserve exactly.

Rebuild the application shell to match Foundation's existing product exactly — do not invent a new navigation system or visual language. This is the persistent platform shell that BrokerOS Home lives inside, and it must not be redesigned in any later step.

TOP BAR (full width, white background, thin bottom border):

- Far left: the Foundation logo mark plus the "Foundation" wordmark

- Center: a search input, placeholder "Search Foundation...", with a "⌘K" shortcut hint

- Far right, in order: a help icon (circle with "?"), a notification bell icon with a red badge showing "7", a chat/message icon with a red badge showing "3", and a profile block: a circular avatar showing initials "MD" (not a photo), "Melissa Davis" in bold, and a dropdown chevron

LEFT SIDEBAR (persistent, light/white background, sits below the top bar on the left, standard app-nav width):

- "OWNERSHIP" as a small uppercase section label, then a row below it: a building icon, "Summit Realty Group," and a dropdown chevron

- Below that, top-level nav items with simple line-style icons, in this exact order: "Home" (house icon, active — light green pill background, green left accent bar, bold text), "Contacts" (people icon), "Deal Tracker" (folder icon)

- Below those, a collapsible group labeled "Transact" with a chevron (shown expanded by default), containing indented items: "Authentisign" (signature icon), "Relationships" (heart icon), "Analytics" (bar chart icon)

- Below the Transact group, a small uppercase section label "CONNECTED APPS" with no items under it yet (this is reserved for future modules — leave empty)

- Bottom of sidebar: a "+ Quick Add" outlined button, and below it a "< Collapse" link that toggles the sidebar to icon-only width

MAIN CONTENT AREA (center, between sidebar and right panel):

- Warm, professional card-based canvas — not a stark white/gray analytics look

- Reserve a placeholder block at the very top labeled "Greeting + Customize placeholder" (dashed border) — this will later hold the personalized greeting and a "⚙ Customize" button

- Directly below it, reserve a full-width placeholder labeled "Banner carousel placeholder"

- Below that, reserve labeled card placeholders in this order: a wide "Today" placeholder, a two-column row with "Needs Your Attention" and "My Business," then a three-column row with "Brokerage Feed," "Upcoming Events," and "Quick Resources"

- Rounded corners and soft shadows on all cards, consistent spacing throughout

RIGHT PANEL (docked to the right of the main content):

- A small pill button reading "✨ Ask Aspen" sits at the top of this column and stays visible at all times, whether or not the full panel below it is expanded

- Below the pill, the "Aspen Assistant" panel itself: header with a sparkle icon, "Aspen Assistant" title, a small "BETA" tag, and an "X" icon on the right that hides this panel (leaving just the pill visible above). Body can say "Aspen content coming soon" for now.

- At the very bottom of the panel, add a secondary "<< Hide Aspen" link/button that does the same thing as the "X" (hides the panel, pill remains). Both controls should behave identically for now.

- Clicking the "✨ Ask Aspen" pill re-shows the full panel if it's hidden.

- No real AI functionality yet — this gets built in a later step.

Layout should be responsive down to tablet width (sidebar collapses to icons, right panel can auto-hide, cards stack vertically). Every later prompt in this build will explicitly say "preserve the Foundation shell exactly as established here" — treat this structure, these exact nav items, and this header composition as fixed unless a future prompt explicitly calls for a new navigation destination under "Connected Apps."

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ed12a83e-f9c0-41ca-a664-53bc1ed9270c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
