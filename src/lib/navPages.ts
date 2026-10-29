/** Nav destinations that are not prototyped yet render at /p/<slug>. */
export const PLACEHOLDER_PREFIX = "/p/";

/** Placeholder destinations, shared with the /p/$ route for page titles. */
export const PLACEHOLDER_PAGES: Record<string, { title: string; area: string; note?: string }> = {
  aspen: { title: "Aspen", area: "Foundation" },
  contacts: { title: "Contacts", area: "Foundation" },
  "deal-tracker": { title: "Deal Tracker", area: "Foundation" },
  "transact/transactions": { title: "Transactions", area: "Transact" },
  "transact/reviews": {
    title: "Reviews",
    area: "Transact",
    note: "Broker OS lights this up: cross-office review queue, phase-gated requirements, exemptions, and Approval → Confirmation → Funding → Filing.",
  },
  "transact/templates": { title: "Templates", area: "Transact" },
  "transact/checklists": {
    title: "Checklists",
    area: "Transact",
    note: "Broker OS lights this up: state default required documents plus brokerage additions, by side, category and phase.",
  },
  "authentisign/signings": { title: "Signings", area: "Authentisign" },
  "authentisign/bulk-signings": { title: "Bulk Signings", area: "Authentisign" },
  "authentisign/layouts": { title: "Layouts", area: "Authentisign" },
  "authentisign/custom-messages": { title: "Custom Messages", area: "Authentisign" },
  relationships: { title: "Relationships", area: "Foundation" },
  analytics: { title: "Analytics", area: "Foundation" },
  documents: { title: "Documents", area: "Foundation" },
  "broker-os/notices": {
    title: "Notices",
    area: "Broker OS",
    note: "Targeted notices with acknowledgement tracking, scoped by hierarchy.",
  },
  "broker-os/funding": {
    title: "Funding",
    area: "Broker OS",
    note: "Funding status and CDA summary pulled from Back Office; QuickBooks for brokerages without Back Office.",
  },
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
  "broker-os/office-reports": {
    title: "Office Reports",
    area: "Broker OS",
    note: "Operating metrics: review time, acknowledgements, onboarding. Production metrics stay in Broker Metrics.",
  },
  "connected/zipform": { title: "zipForm", area: "Connected Tools" },
  "connected/broker-metrics": { title: "Broker Metrics", area: "Connected Tools" },
  "connected/boost": { title: "Boost", area: "Connected Tools" },
  "connected/spacio": { title: "Spacio", area: "Connected Tools" },
};
