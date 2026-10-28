/**
 * Access configuration: plain data only. Helpers in access.ts read this and never name people or units.
 * The capability matrix lives in roleCapabilities.ts (CAPABILITIES) and is referenced here.
 */
import { CAPABILITIES } from "./roleCapabilities";

export interface ViewGrant { personId?: string; role?: string; unitId: string; includeBelow: boolean }
export interface AccessConfig {
  defaultRules: {
    /** A person may view their home unit and everything beneath it. */
    homeUnitAndBelow: boolean;
    /** A role's managed units (and below) are viewable. */
    managedUnitsViewable: boolean;
  };
  viewGrants: ViewGrant[];
  capabilities: typeof CAPABILITIES;
}

export const ACCESS_CONFIG: AccessConfig = {
  defaultRules: { homeUnitAndBelow: true, managedUnitsViewable: true },
  viewGrants: [
    { personId: "melissa-davis", unitId: "austin-central", includeBelow: true },
    { personId: "melissa-davis", unitId: "dallas-north", includeBelow: true },
  ],
  capabilities: CAPABILITIES,
};

/** Data kinds: personal data is never filtered by the selected context; hierarchy-scoped data is. */
export type DataScope = "personal" | "hierarchy";
export const DATA_KINDS: Record<string, DataScope> = {
  event: "hierarchy",
  training: "hierarchy",
  resource: "hierarchy",
  announcement: "hierarchy",
  personal_event: "personal",
  rsvp: "personal",
  notification: "personal",
  reservation: "personal",
  shift: "personal",
  personal_task: "personal",
};

/** Home city content by unit: a unit at or below a listed unit uses that city; everything else uses the default. */
export const HOME_CITY_BY_UNIT: { unitId: string; city: "austin" | "dallas" }[] = [
  { unitId: "dallas-fort-worth", city: "dallas" },
];
export const DEFAULT_HOME_CITY = "austin" as const;
