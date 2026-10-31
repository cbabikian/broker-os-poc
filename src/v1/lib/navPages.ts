/** Nav destinations that are not prototyped yet render at /p/<slug>. */
export const PLACEHOLDER_PREFIX = "/v1/p/";

/** Placeholder destinations, shared with the /p/$ route for page titles. */
export const PLACEHOLDER_PAGES: Record<string, { title: string; area: string; note?: string }> = {
  aspen: { title: "Aspen", area: "Foundation" },
  contacts: { title: "Contacts", area: "Foundation" },
  "deal-tracker": { title: "Deal Tracker", area: "Foundation" },
  "transact/templates": { title: "Templates", area: "Transact" },
  "authentisign/signings": { title: "Signings", area: "Authentisign" },
  "authentisign/bulk-signings": { title: "Bulk Signings", area: "Authentisign" },
  "authentisign/layouts": { title: "Layouts", area: "Authentisign" },
  "authentisign/custom-messages": { title: "Custom Messages", area: "Authentisign" },
  "calendar/reservations": {
    title: "Reservations & Shifts",
    area: "Calendar",
    note: "Rooms, equipment and floor shifts. Low usage (1.2% of brokerages); decided customer by customer, so not in this POC.",
  },
  relationships: { title: "Relationships", area: "Foundation" },
  analytics: { title: "Analytics", area: "Foundation" },
  documents: { title: "Documents", area: "Foundation" },
  "broker-os/onboarding": {
    title: "Onboarding",
    area: "Broker OS",
    note: "Agent onboarding and offboarding, writing back to the Platform roster.",
  },
  "broker-os/policies": {
    title: "Policies",
    area: "Broker OS",
    note: "Policies and procedures with required acknowledgements.",
  },
  "connected/zipform": { title: "zipForm", area: "Connected Tools" },
  "connected/broker-metrics": { title: "Broker Metrics", area: "Connected Tools" },
  "connected/boost": { title: "Boost", area: "Connected Tools" },
  "connected/spacio": { title: "Spacio", area: "Connected Tools" },
};
