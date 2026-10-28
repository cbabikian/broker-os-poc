export type Role = "Agent" | "Broker" | "Admin";

export const ROLES: Role[] = ["Agent", "Broker", "Admin"];

/** Broker and Admin both see office-wide operational additions. */
export const isOfficeLevel = (role: Role) => role === "Broker" || role === "Admin";
